import { DEFAULT_LOCATION } from './weather.js';
import { DEFAULT_ALERTS } from './alerts.js';

const settingsKey = 'meteo-argentina:settings:v1';
const weatherKey = 'meteo-argentina:weather:v1';

export const DEFAULT_SETTINGS = {
  location: DEFAULT_LOCATION,
  favorites: [DEFAULT_LOCATION],
  temperatureUnit: 'celsius',
  precipitationUnit: 'mm',
  windUnit: 'km/h',
  pressureUnit: 'hPa',
  interval: 15,
  hourCycle: 'h23',
  theme: 'system',
  nightStart: '22:30',
  nightEnd: '07:00',
  dimAtNight: false,
  station: false,
  wakeLock: true,
  rest: false,
  restStart: '00:00',
  restEnd: '06:00',
  rainThreshold: 0.1,
  textScale: 100,
  orientation: 'auto',
  modules: {metrics: true, rain: true, temperature: true, today: true, daily: true},
  alerts: {},
};

const allowedSettings = {
  temperatureUnit: ['celsius', 'fahrenheit'],
  precipitationUnit: ['mm', 'in'],
  windUnit: ['km/h', 'm/s', 'mph'],
  pressureUnit: ['hPa', 'inHg'],
  interval: [5, 10, 15, 30, 60],
  hourCycle: ['h23', 'h12'],
  theme: ['system', 'light', 'dark', 'schedule', 'sun'],
  textScale: [90, 100, 110, 125, 150],
  orientation: ['auto', 'portrait', 'landscape'],
};

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isTime = value => Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000;
const optionalTime = value => value == null || isTime(value);
const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function locationKey(location) {
  return `${location.latitude.toFixed(5)},${location.longitude.toFixed(5)}`;
}

function normalizeLocation(location) {
  if (!isRecord(location) || typeof location.name !== 'string'
    || !Number.isFinite(location.latitude) || Math.abs(location.latitude) > 90
    || !Number.isFinite(location.longitude) || Math.abs(location.longitude) > 180) return null;

  const {name, latitude, longitude} = location;
  const picked = {name, latitude, longitude};
  for (const key of ['region', 'country', 'countryCode', 'timezone']) {
    if (typeof location[key] === 'string') picked[key] = location[key];
  }
  if (Number.isSafeInteger(location.id)) picked.id = location.id;
  return picked;
}

export function loadSettings() {
  const saved = read(settingsKey, {});
  const settings = {
    ...DEFAULT_SETTINGS,
    location: normalizeLocation(saved.location) ?? DEFAULT_LOCATION,
    favorites: Array.isArray(saved.favorites) ? saved.favorites.map(normalizeLocation).filter(Boolean) : [...DEFAULT_SETTINGS.favorites],
    modules: {...DEFAULT_SETTINGS.modules},
    alerts: {},
  };
  for (const [key, choices] of Object.entries(allowedSettings)) {
    if (choices.includes(saved[key])) settings[key] = saved[key];
  }
  for (const key of ['station', 'wakeLock', 'rest', 'dimAtNight']) {
    if (typeof saved[key] === 'boolean') settings[key] = saved[key];
  }
  for (const key of ['nightStart', 'nightEnd', 'restStart', 'restEnd']) {
    if (typeof saved[key] === 'string' && clockTime.test(saved[key])) settings[key] = saved[key];
  }
  if (Number.isFinite(saved.rainThreshold) && saved.rainThreshold >= 0.01 && saved.rainThreshold <= 30) {
    settings.rainThreshold = saved.rainThreshold;
  }
  for (const key of Object.keys(settings.modules)) {
    if (typeof saved.modules?.[key] === 'boolean') settings.modules[key] = saved.modules[key];
  }
  for (const [key, fallback] of Object.entries(DEFAULT_ALERTS)) {
    const value = saved.alerts?.[key];
    if (typeof fallback === 'boolean' ? typeof value === 'boolean' : Number.isFinite(value)) settings.alerts[key] = value;
  }
  return settings;
}

export function saveSettings(settings) {
  return write(settingsKey, settings);
}

function validTimeline(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows.every((row, index) =>
    isTime(row?.time) && (index === 0 || row.time > rows[index - 1].time));
}

function validWeather(weather) {
  return isTime(weather?.fetchedAt) && weather.fetchedAt <= Date.now()
    && isTime(weather.current?.time) && optionalTime(weather.current.visibilityTime)
    && validTimeline(weather.hourly) && validTimeline(weather.daily)
    && weather.daily.every(({sunrise, sunset}) => optionalTime(sunrise) && optionalTime(sunset))
    && Array.isArray(weather.rain) && weather.rain.every((item, index) =>
      isTime(item?.start) && isTime(item.end) && item.start < item.end
      && (index === 0 || item.start >= weather.rain[index - 1].end));
}

export function readWeather(location) {
  const saved = read(weatherKey, {});
  const weather = saved[locationKey(location)];
  return validWeather(weather) ? weather : null;
}

export function saveWeather(location, weather) {
  if (!validWeather(weather)) return false;
  const saved = read(weatherKey, {});
  const cache = isRecord(saved) ? saved : {};
  cache[locationKey(location)] = weather;
  const latest = Object.entries(cache)
    .filter(([, snapshot]) => validWeather(snapshot))
    .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)
    .slice(0, 5);
  return write(weatherKey, Object.fromEntries(latest));
}
