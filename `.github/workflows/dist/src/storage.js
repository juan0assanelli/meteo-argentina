import { DEFAULT_LOCATION } from './weather.js';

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

function validLocation(location) {
  return location && typeof location.name === 'string'
    && Number.isFinite(location.latitude) && Math.abs(location.latitude) <= 90
    && Number.isFinite(location.longitude) && Math.abs(location.longitude) <= 180;
}

export function loadSettings() {
  const saved = read(settingsKey, {});
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    location: validLocation(saved.location) ? saved.location : DEFAULT_LOCATION,
    favorites: Array.isArray(saved.favorites) ? saved.favorites.filter(validLocation) : DEFAULT_SETTINGS.favorites,
    modules: {...DEFAULT_SETTINGS.modules, ...saved.modules},
    alerts: {...saved.alerts},
  };
}

export function saveSettings(settings) {
  return write(settingsKey, settings);
}

export function readWeather(location) {
  const saved = read(weatherKey, {});
  const weather = saved[locationKey(location)];
  return weather?.current && Array.isArray(weather?.daily) && Number.isFinite(weather.fetchedAt)
    ? weather : null;
}

export function saveWeather(location, weather) {
  const cache = read(weatherKey, {});
  cache[locationKey(location)] = weather;
  const latest = Object.entries(cache).sort((a, b) => b[1].fetchedAt - a[1].fetchedAt).slice(0, 5);
  return write(weatherKey, Object.fromEntries(latest));
}
