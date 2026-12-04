import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LOCATION, analyzeRain, analyzeTemperature,
  normalizeForecast, openMeteoProvider, rainIntensityLevel, windDirection,
} from '../src/weather.js';

const minute = 60_000;
const hour = 60 * minute;
const base = Date.parse('2026-03-16T08:00:00Z');

function interval(index, amount, probability = null) {
  return {
    start: base + index * 15 * minute,
    end: base + (index + 1) * 15 * minute,
    amount,
    intensity: amount === null ? null : amount * 4,
    probability,
  };
}

function payload() {
  return {
    timezone: 'Europe/Madrid',
    utc_offset_seconds: 3600,
    current: { time: base / 1000, interval: 900, temperature_2m: 8, pressure_msl: 1021, is_day: 1 },
    hourly: {
      time: [base / 1000, (base + hour) / 1000, (base + 2 * hour) / 1000],
      temperature_2m: [8, 10, 11],
      is_day: [1, 1, 1],
      precipitation_probability: [3, 60, 25],
      precipitation: [0, 0.6, 0.2],
    },
    minutely_15: {
      time: [base / 1000, (base + 15 * minute) / 1000, (base + hour) / 1000, (base + 75 * minute) / 1000],
      precipitation: [0, 0.25, 0.35, 0.2],
    },
    daily: {
      time: [Date.parse('2026-03-15T23:00:00Z') / 1000],
      sunrise: [Date.parse('2026-03-16T06:25:00Z') / 1000],
      temperature_2m_max: [14],
    },
  };
}

test('la previsión conserva unidades, faltantes y probabilidad del bloque horario', () => {
  const forecast = normalizeForecast(payload(), DEFAULT_LOCATION, base);
  assert.equal(forecast.timezone, 'Europe/Madrid');
  assert.equal(forecast.current.time, base);
  assert.equal(forecast.current.pressure, 1021);
  assert.equal(forecast.current.isDay, true);
  assert.equal(forecast.current.feelsLike, null);
  assert.equal(forecast.daily[0].date, '2026-03-16');
  assert.equal(forecast.daily[0].sunrise, Date.parse('2026-03-16T06:25:00Z'));
  assert.deepEqual(forecast.rainResolution, { minutes: 15, interpolated: null });
  assert.deepEqual(forecast.rain[1], interval(0, 0.25, 60));
  assert.deepEqual(forecast.rain[3], interval(4, 0.2, 25));
  assert.deepEqual(forecast.rain.map(({ probability }) => probability), [3, 60, 60, 25]);
});

test('la visibilidad actual se conserva en metros y prevalece sobre la horaria', () => {
  const data = payload();
  data.current.visibility = 0;
  data.hourly.visibility = [900, 2_500, 7_000];
  const forecast = normalizeForecast(data, DEFAULT_LOCATION);
  assert.equal(forecast.current.visibility, 0);
  assert.equal(forecast.current.visibilityTime, base);
  assert.equal(forecast.current.visibilitySource, 'current');
  assert.equal(forecast.hourly[1].visibility, 2_500);
});

test('la visibilidad horaria sirve de respaldo solo a una hora o menos', () => {
  const data = payload();
  data.current.time = (base + 30 * minute) / 1000;
  data.current.visibility = -1;
  data.hourly.visibility = [900, 2_500, 7_000];
  let forecast = normalizeForecast(data, DEFAULT_LOCATION);
  assert.equal(forecast.current.visibility, 900);
  assert.equal(forecast.current.visibilityTime, base);
  assert.equal(forecast.current.visibilitySource, 'hourly');

  data.hourly.visibility = [null, '2500', 7_000];
  forecast = normalizeForecast(data, DEFAULT_LOCATION);
  assert.equal(forecast.current.visibility, null);
  assert.equal(forecast.current.visibilityTime, null);
  assert.equal(forecast.current.visibilitySource, null);
});

test('una respuesta inválida no se convierte en una previsión con datos ficticios', () => {
  const data = payload();
  data.hourly.time = '1796374800';
  assert.throws(() => normalizeForecast(data, DEFAULT_LOCATION), /previsión incompleta/);
  assert.throws(() => normalizeForecast(null, DEFAULT_LOCATION), /previsión incompleta/);
  const emptyPayload = {
    current: { time: base / 1000 },
    hourly: { time: [base / 1000] },
    daily: { time: [base / 1000] },
  };
  assert.throws(() => normalizeForecast(emptyPayload, DEFAULT_LOCATION), /valores meteorológicos utilizables/);
});

test('el respaldo horario conserva su resolución original y sus acumulados', () => {
  const data = payload();
  data.minutely_15.precipitation.fill(null);
  const forecast = normalizeForecast(data, DEFAULT_LOCATION);
  assert.deepEqual(forecast.rainResolution, { minutes: 60, interpolated: false });
  assert.deepEqual(forecast.rain[1], { start: base, end: base + hour, amount: 0.6, intensity: 0.6, probability: 60 });
});

test('descarta cantidades negativas y usa resolución horaria si la serie de 15 min está dañada', () => {
  const data = payload();
  data.minutely_15.time = [base / 1000, base / 1000];
  data.hourly.precipitation = [-4, 0.6, null];
  data.hourly.precipitation_probability = [105, 60, -10];
  data.current.relative_humidity_2m = 106;
  const forecast = normalizeForecast(data, DEFAULT_LOCATION);
  assert.equal(forecast.rainResolution.minutes, 60);
  assert.deepEqual(forecast.rain.map(({ amount }) => amount), [null, 0.6, null]);
  assert.deepEqual(forecast.rain.map(({ probability }) => probability), [null, 60, null]);
  assert.equal(forecast.current.humidity, null);
});

test('los días mantienen la fecha local y las dos horas repetidas durante el cambio de otoño', () => {
  const data = payload();
  data.utc_offset_seconds = 7200;
  data.daily.time = ['2026-10-24T22:00:00Z', '2026-10-25T22:00:00Z'].map((value) => Date.parse(value) / 1000);
  data.hourly.time = ['2026-10-25T00:00:00Z', '2026-10-25T01:00:00Z'].map((value) => Date.parse(value) / 1000);
  const forecast = normalizeForecast(data, DEFAULT_LOCATION);
  const day = new Intl.DateTimeFormat('es', { timeZone: forecast.timezone, day: 'numeric' });
  const localHour = new Intl.DateTimeFormat('es', { timeZone: forecast.timezone, hour: 'numeric', hourCycle: 'h23' });
  assert.deepEqual(forecast.daily.map((point) => point.date), ['2026-10-25', '2026-10-26']);
  assert.deepEqual(forecast.daily.map((point) => day.format(point.time)), ['25', '26']);
  assert.deepEqual(forecast.hourly.map((point) => Number(localHour.format(point.time))), [2, 2]);
  assert.equal(forecast.hourly[1].time - forecast.hourly[0].time, hour);
});

test('agrupa episodios consecutivos, detecta el pico y suma milímetros de cada intervalo', () => {
  const rain = [interval(-1, 0), interval(0, 0.2, 15), interval(1, 0.4, 80), interval(2, 0.05, 30), interval(3, 0.3, 20), interval(4, 0.02)];
  const result = analyzeRain({ rain }, { now: base - 5 * minute, hours: 1, threshold: 0.1 });
  assert.equal(result.complete, true);
  assert.equal(result.probability, 80);
  assert.equal(result.accumulated, 0.95);
  assert.equal(result.episodes.length, 2);
  assert.deepEqual(result.nextEpisode, {
    start: base,
    end: base + 30 * minute,
    durationMinutes: 30,
    accumulated: 0.6,
    peakTime: base + 30 * minute,
    peakStart: base + 15 * minute,
    peakIntensity: 1.6,
    probability: 80,
    ongoing: false,
    remainingMinutes: 5,
    startBounded: true,
    endBounded: true,
  });
});

test('un episodio activo continúa fuera de la vista, con final sin confirmar cuando faltan intervalos', () => {
  const rain = [interval(-2, 0.1), interval(-1, 0.2), interval(0, 0.2), interval(1, null), interval(2, 0.3)];
  const result = analyzeRain({ rain }, { now: base, hours: 1 });
  assert.equal(result.complete, false);
  assert.equal(result.nextEpisode.ongoing, true);
  assert.equal(result.nextEpisode.startBounded, false);
  assert.equal(result.nextEpisode.endBounded, false);
  assert.equal(result.nextEpisode.durationMinutes, 45);
  assert.equal(result.nextEpisode.remainingMinutes, 0);
  assert.equal(result.episodes[1].startBounded, false);
  assert.equal(result.episodes[1].endBounded, false);
});

test('diferencia una previsión seca, un intervalo no disponible y un salto temporal', () => {
  const dry = analyzeRain({ rain: [0, 1, 2, 3].map((index) => interval(index, 0)) }, { now: base, hours: 1, threshold: 0 });
  assert.equal(dry.complete, true);
  assert.equal(dry.accumulated, 0);
  assert.deepEqual(dry.episodes, []);
  const missing = analyzeRain({ rain: [interval(0, null)] }, { now: base, hours: 1 });
  assert.equal(missing.complete, false);
  assert.equal(missing.accumulated, null);
  const gap = analyzeRain({ rain: [interval(0, 1), interval(2, 1)] }, { now: base, hours: 1 });
  assert.equal(gap.complete, false);
  assert.equal(gap.episodes.length, 2);
});

test('encuentra extremos, ascenso sostenido y mínima nocturna sin confundir sensación y temperatura', () => {
  const hourly = [8, 9, 11, 12, 9, 6, 7, null].map((temperature, index) => ({
    time: base + index * hour,
    temperature,
    feelsLike: [6, 8, 10, 9, 3, 5, 6, null][index],
    isDay: index < 4,
  }));
  const result = analyzeTemperature({ hourly }, { now: base + hour / 2, hours: 7 });
  assert.equal(result.points.length, 7);
  assert.equal(result.max, hourly[3]);
  assert.equal(result.min, hourly[5]);
  assert.equal(result.warmup, hourly[1]);
  assert.equal(result.overnightMin, hourly[5]);
  assert.equal(result.coldestFeelsLike, hourly[4]);
});

test('clasifica intensidad con límites inclusivos de AEMET y convierte la dirección del viento', () => {
  assert.deepEqual([null, 0, 2, 2.01, 15, 15.01, 30, 30.01, 60, 60.01].map((rate) => rainIntensityLevel(rate).id),
    ['unknown', 'dry', 'light', 'moderate', 'moderate', 'heavy', 'heavy', 'very-heavy', 'very-heavy', 'torrential']);
  assert.equal(windDirection(270), 'O');
  assert.equal(windDirection(359), 'N');
  assert.equal(windDirection(null), '—');
});

test('solicita un reemplazo horario si el servicio rechaza los intervalos de 15 minutos', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.searchParams.has('minutely_15')) return { ok: false, status: 400, json: async () => ({ reason: 'Unsupported minutely_15 data' }) };
    const data = payload();
    delete data.minutely_15;
    return { ok: true, json: async () => data };
  };
  const forecast = await openMeteoProvider.getForecast(DEFAULT_LOCATION, { fetchImpl });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].searchParams.get('timezone'), 'auto');
  assert.equal(calls[0].searchParams.get('timeformat'), 'unixtime');
  assert.ok(calls[0].searchParams.get('current').split(',').includes('visibility'));
  assert.ok(calls[0].searchParams.get('hourly').split(',').includes('visibility'));
  assert.equal(calls[0].searchParams.get('forecast_days'), '10');
  assert.equal(forecast.rainResolution.minutes, 60);
});

test('separa calidad del aire, búsqueda y validación de coordenadas', async () => {
  const fetchImpl = async (url) => ({
    ok: true,
    json: async () => url.hostname.startsWith('air-')
      ? { current: { time: base / 1000, european_aqi: 32, pm2_5: 10, pm10: 14 } }
      : { results: [{ name: 'Mondragón', latitude: 43.06441, longitude: -2.48977, admin2: 'Gipuzkoa', country: 'España', country_code: 'ES', timezone: 'Europe/Madrid' }] },
  });
  assert.deepEqual(await openMeteoProvider.getAirQuality(DEFAULT_LOCATION, { fetchImpl }), { time: base, europeanAQI: 32, pm25: 10, pm10: 14 });
  const [place] = await openMeteoProvider.searchLocations('Arrasate', { fetchImpl });
  assert.equal(place.timezone, 'Europe/Madrid');
  assert.equal(place.countryCode, 'ES');
  assert.deepEqual(await openMeteoProvider.searchLocations('a', { fetchImpl }), []);
  await assert.rejects(() => openMeteoProvider.getForecast({ latitude: 91, longitude: 0 }, { fetchImpl }), RangeError);
});
