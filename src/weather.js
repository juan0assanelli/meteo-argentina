const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

export const DEFAULT_LOCATION = Object.freeze({
  name: 'Arrasate',
  region: 'Gipuzkoa',
  country: 'España',
  countryCode: 'ES',
  latitude: 43.06441,
  longitude: -2.48977,
  timezone: 'Europe/Madrid',
});

const currentFields = {
  temperature: 'temperature_2m',
  feelsLike: 'apparent_temperature',
  humidity: 'relative_humidity_2m',
  pressure: 'pressure_msl',
  windSpeed: 'wind_speed_10m',
  windDirection: 'wind_direction_10m',
  windGust: 'wind_gusts_10m',
  precipitation: 'precipitation',
  weatherCode: 'weather_code',
  uvIndex: 'uv_index',
  visibility: 'visibility',
};

const hourlyFields = {
  ...currentFields,
  probability: 'precipitation_probability',
};

const dailyFields = {
  max: 'temperature_2m_max',
  min: 'temperature_2m_min',
  weatherCode: 'weather_code',
  probability: 'precipitation_probability_max',
  precipitation: 'precipitation_sum',
  windSpeed: 'wind_speed_10m_max',
  windGust: 'wind_gusts_10m_max',
  uvIndex: 'uv_index_max',
};

const airQualityFields = {
  europeanAQI: 'european_aqi',
  pm25: 'pm2_5',
  pm10: 'pm10',
};

const queryFields = (fields, extra = []) => [...Object.values(fields), ...extra].join(',');
const numberOrNull = (value) => Number.isFinite(value) ? value : null;
const milliseconds = (value) => Number.isSafeInteger(value) && Math.abs(value) < 8_640_000_000_000 ? value * 1000 : null;
const daylight = (value) => value === 1 ? true : value === 0 ? false : null;
const nonNegativeFields = new Set(['humidity', 'pressure', 'windSpeed', 'windDirection', 'windGust', 'precipitation', 'weatherCode', 'uvIndex', 'visibility', 'probability', 'europeanAQI', 'pm25', 'pm10']);

function validTimeline(values) {
  return Array.isArray(values) && values.length > 0 && values.every((time, index) =>
    milliseconds(time) !== null && (index === 0 || time > values[index - 1]));
}

function metricValue(field, raw) {
  const value = numberOrNull(raw);
  if (value < 0 && nonNegativeFields.has(field)) return null;
  if (value > 100 && (field === 'humidity' || field === 'probability')) return null;
  if (value > 360 && field === 'windDirection') return null;
  return value;
}

function project(fields, getValue) {
  return Object.fromEntries(Object.entries(fields).map(([field, source]) => [field, metricValue(field, getValue(source))]));
}

function timezoneFor(timezone) {
  try {
    new Intl.DateTimeFormat('es', { timeZone: timezone }).format(0);
    return timezone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function validCoordinates(location) {
  return Number.isFinite(location?.latitude) && Math.abs(location.latitude) <= 90
    && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180;
}

function coordinateParameters(location) {
  if (!validCoordinates(location)) {
    throw new RangeError('Las coordenadas no son válidas.');
  }
  const { latitude, longitude } = location;
  return { latitude, longitude, timezone: 'auto', timeformat: 'unixtime' };
}

async function getJSON(endpoint, params, { signal, fetchImpl = globalThis.fetch, timeoutMs = 12_000 } = {}) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams(params);
  const request = new AbortController();
  const abort = () => request.abort(signal.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => request.abort(new Error('Open-Meteo tardó demasiado en responder.')), timeoutMs);
  try {
    const response = await fetchImpl(url, { signal: request.signal });
    const data = await response.json();
    if (!response.ok || data?.error) {
      const error = new Error(data?.reason || `Open-Meteo respondió con HTTP ${response.status}.`);
      error.status = response.status;
      throw error;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Open-Meteo devolvió un formato de respuesta inesperado.');
    }
    return data;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

function utcRepresentation(timestamp, formatter) {
  const parts = Object.fromEntries(formatter.formatToParts(timestamp).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function normalizeDays(data, timezone) {
  const source = data.daily;
  const fixedOffset = (numberOrNull(data.utc_offset_seconds) ?? 0) * 1000;
  const localClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
  });

  return source.time.map((timestamp, index) => {
    // Open-Meteo groups daily data with the offset at request time, even over a DST transition.
    const fixedMidnight = timestamp * 1000;
    const calendarMidnight = fixedMidnight + fixedOffset;
    const date = new Date(calendarMidnight).toISOString().slice(0, 10);
    const localNoon = calendarMidnight + 12 * HOUR;
    const noonProbe = fixedMidnight + 12 * HOUR;
    const time = noonProbe + localNoon - utcRepresentation(noonProbe, localClock);
    return {
      time,
      date,
      sunrise: milliseconds(source.sunrise?.[index]),
      sunset: milliseconds(source.sunset?.[index]),
      ...project(dailyFields, (key) => source[key]?.[index]),
    };
  });
}

function normalizeRain(source, hourly, reference) {
  const times = validTimeline(source?.time) ? source.time : [];
  const minutely = times.map((time, index) => ({
    end: time * 1000,
    amount: metricValue('precipitation', source.precipitation?.[index]),
  }));
  const hasQuarterHours = minutely.some(({ end, amount }) => end > reference && amount !== null);
  const minutes = hasQuarterHours ? 15 : 60;
  const readings = hasQuarterHours ? minutely : hourly.map(({ time, precipitation }) => ({ end: time, amount: precipitation }));
  let hourIndex = 0;

  const rain = readings.map(({ end, amount }) => {
    // The total belongs to the interval before the reported timestamp. Probability stays hourly.
    while (hourly[hourIndex]?.time < end) hourIndex++;
    const probabilityHour = hourly[hourIndex];
    const probability = probabilityHour && probabilityHour.time - HOUR < end ? probabilityHour.probability : null;
    return {
      start: end - minutes * MINUTE,
      end,
      amount,
      intensity: amount === null ? null : amount * 60 / minutes,
      probability,
    };
  });

  return { rain, rainResolution: { minutes, interpolated: hasQuarterHours ? null : false } };
}

function currentVisibility(current, hourly) {
  if (current.visibility !== null) {
    return { visibility: current.visibility, visibilityTime: current.time, visibilitySource: 'current' };
  }
  let distance = HOUR + 1;
  let sample = null;
  for (const point of hourly) {
    if (point.time > current.time + HOUR) break;
    if (point.visibility === null) continue;
    const difference = Math.abs(point.time - current.time);
    if (difference < distance) {
      distance = difference;
      sample = point;
    }
  }
  return {
    visibility: sample?.visibility ?? null,
    visibilityTime: sample?.time ?? null,
    visibilitySource: sample ? 'hourly' : null,
  };
}

function hasReadings(record, fields) {
  return Object.keys(fields).some((field) => record[field] !== null);
}

export function normalizeForecast(data, location, fetchedAt = Date.now()) {
  if (milliseconds(data?.current?.time) === null || !validTimeline(data.hourly?.time) || !validTimeline(data.daily?.time)) {
    throw new Error('Open-Meteo devolvió una previsión incompleta.');
  }
  const timezone = timezoneFor(data.timezone || location.timezone);
  const current = {
    time: milliseconds(data.current.time),
    intervalMinutes: numberOrNull(data.current.interval) === null ? null : data.current.interval / 60,
    isDay: daylight(data.current.is_day),
    ...project(currentFields, (key) => data.current[key]),
  };
  const hourly = data.hourly.time.map((time, index) => ({
    time: milliseconds(time),
    isDay: daylight(data.hourly.is_day?.[index]),
    ...project(hourlyFields, (key) => data.hourly[key]?.[index]),
  }));
  const daily = normalizeDays(data, timezone);
  const normalizedRain = normalizeRain(data.minutely_15, hourly, current.time);
  if (!hasReadings(current, currentFields)
    && !hourly.some((point) => hasReadings(point, hourlyFields))
    && !daily.some((point) => hasReadings(point, dailyFields))
    && !normalizedRain.rain.some(({ amount }) => amount !== null)) {
    throw new Error('Open-Meteo no devolvió valores meteorológicos utilizables.');
  }
  return {
    location: { ...location, timezone },
    timezone,
    fetchedAt,
    current: { ...current, ...currentVisibility(current, hourly) },
    hourly,
    daily,
    ...normalizedRain,
  };
}

export const openMeteoProvider = Object.freeze({
  async getForecast(location, options) {
    const params = {
      ...coordinateParameters(location),
      temperature_unit: 'celsius',
      wind_speed_unit: 'kmh',
      precipitation_unit: 'mm',
      forecast_days: 10,
      current: queryFields(currentFields, ['is_day']),
      hourly: queryFields(hourlyFields, ['is_day']),
      daily: queryFields(dailyFields, ['sunrise', 'sunset']),
    };
    let data;
    try {
      data = await getJSON(FORECAST_URL, {
        ...params,
        minutely_15: 'precipitation',
        past_minutely_15: 48,
        forecast_minutely_15: 192,
      }, options);
    } catch (error) {
      if (error.status !== 400 || !/minutely|15.minute/i.test(error.message)) throw error;
      data = await getJSON(FORECAST_URL, params, options);
    }
    return normalizeForecast(data, location);
  },

  async getAirQuality(location, options) {
    const data = await getJSON(AIR_QUALITY_URL, {
      ...coordinateParameters(location),
      current: queryFields(airQualityFields),
    }, options);
    const time = milliseconds(data.current?.time);
    if (time === null) return null;
    return {
      time,
      ...project(airQualityFields, (key) => data.current[key]),
    };
  },

  async searchLocations(query, options) {
    const name = query.trim();
    if (name.length < 2) return [];
    const data = await getJSON(GEOCODING_URL, { name, count: 10, language: 'es', format: 'json' }, options);
    const places = Array.isArray(data.results) ? data.results : [];
    return places.filter((place) => validCoordinates(place) && typeof place.name === 'string').map((place) => ({
      id: place.id,
      name: place.name,
      region: place.admin2 || place.admin1 || '',
      country: place.country || '',
      countryCode: place.country_code || null,
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: place.timezone || null,
    }));
  },
});

const WIND_POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];

export function windDirection(degrees) {
  if (!Number.isFinite(degrees)) return '—';
  return WIND_POINTS[((Math.round(degrees / 22.5) % 16) + 16) % 16];
}

export function rainIntensityLevel(mmPerHour) {
  if (!Number.isFinite(mmPerHour)) return { id: 'unknown', label: 'Sin datos' };
  if (mmPerHour <= 0) return { id: 'dry', label: 'Sin precipitación' };
  // In AEMET's intensity classes, each upper bound is inclusive.
  if (mmPerHour <= 2) return { id: 'light', label: 'Débil' };
  if (mmPerHour <= 15) return { id: 'moderate', label: 'Moderada' };
  if (mmPerHour <= 30) return { id: 'heavy', label: 'Fuerte' };
  if (mmPerHour <= 60) return { id: 'very-heavy', label: 'Muy fuerte' };
  return { id: 'torrential', label: 'Torrencial' };
}

const validAmount = ({ amount }) => Number.isFinite(amount) && amount >= 0;
const roundAmount = (value) => Number(value.toFixed(3));

function maximumProbability(intervals) {
  const values = intervals.map(({ probability }) => probability).filter(Number.isFinite);
  return values.length ? Math.max(...values) : null;
}

function hasRainCoverage(intervals, now, end) {
  let coveredUntil = now;
  for (const interval of intervals) {
    if (!validAmount(interval) || interval.start > coveredUntil) return false;
    coveredUntil = Math.max(coveredUntil, interval.end);
    if (coveredUntil >= end) return true;
  }
  return false;
}

export function analyzeRain(weather, { now = Date.now(), hours = 6, threshold = 0.1 } = {}) {
  const rain = weather?.rain ?? [];
  const end = now + hours * HOUR;
  const intervals = rain.filter((interval) => interval.end > now && interval.start < end);
  const known = intervals.filter(validAmount);
  const episodes = [];
  let first = 0;
  const qualifies = (interval) => validAmount(interval) && interval.amount > 0 && interval.amount >= threshold;

  while (first < rain.length) {
    if (!qualifies(rain[first])) {
      first++;
      continue;
    }
    let last = first;
    while (rain[last + 1]?.start === rain[last].end && qualifies(rain[last + 1])) last++;
    const start = rain[first].start;
    const finish = rain[last].end;
    if (finish > now && start < end) {
      const group = rain.slice(first, last + 1);
      const peak = group.reduce((strongest, interval) => interval.intensity > strongest.intensity ? interval : strongest);
      const previous = rain[first - 1];
      const following = rain[last + 1];
      episodes.push({
        start,
        end: finish,
        durationMinutes: (finish - start) / MINUTE,
        accumulated: roundAmount(group.reduce((sum, interval) => sum + interval.amount, 0)),
        peakTime: peak.end,
        peakStart: peak.start,
        peakIntensity: peak.intensity,
        probability: maximumProbability(group),
        ongoing: start <= now,
        remainingMinutes: Math.max(0, Math.ceil((start - now) / MINUTE)),
        startBounded: previous?.end === start && validAmount(previous),
        endBounded: following?.start === finish && validAmount(following),
      });
    }
    if (start >= end) break;
    first = last + 1;
  }

  return {
    now,
    end,
    intervals,
    episodes,
    nextEpisode: episodes[0] ?? null,
    probability: maximumProbability(intervals),
    accumulated: known.length ? roundAmount(known.reduce((sum, interval) => sum + interval.amount, 0)) : null,
    complete: hasRainCoverage(intervals, now, end),
  };
}

function extreme(points, key, compare) {
  return points.reduce((selected, point) => {
    if (!Number.isFinite(point[key])) return selected;
    return selected === null || compare(point[key], selected[key]) ? point : selected;
  }, null);
}

function sustainedWarmup(points) {
  for (let index = 0; index + 2 < points.length; index++) {
    const [start, middle, end] = [points[index], points[index + 1], points[index + 2]];
    if (middle.time - start.time !== HOUR || end.time - middle.time !== HOUR) continue;
    if (![start, middle, end].every((point) => Number.isFinite(point.temperature))) continue;
    if (middle.temperature > start.temperature && end.temperature > middle.temperature && end.temperature - start.temperature >= 2) return start;
  }
  return null;
}

export function analyzeTemperature(weather, { now = Date.now(), hours = 24 } = {}) {
  const end = now + hours * HOUR;
  const points = (weather?.hourly ?? []).filter(({ time }) => time >= now && time <= end);
  const below = (left, right) => left < right;
  return {
    points,
    max: extreme(points, 'temperature', (left, right) => left > right),
    min: extreme(points, 'temperature', below),
    warmup: sustainedWarmup(points),
    overnightMin: extreme(points.filter(({ isDay }) => isDay === false), 'temperature', below),
    coldestFeelsLike: extreme(points, 'feelsLike', below),
  };
}
