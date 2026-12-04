import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { DEFAULT_SETTINGS, loadSettings, locationKey, readWeather, saveSettings, saveWeather } from '../src/storage.js';

const settingsKey = 'meteo-argentina:settings:v1';
const weatherKey = 'meteo-argentina:weather:v1';
const location = DEFAULT_SETTINGS.location;
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

beforeEach(() => {
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
  });
});

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
  else delete globalThis.localStorage;
});

function snapshot(fetchedAt = Date.now() - 10_000) {
  return {
    fetchedAt,
    timezone: 'Europe/Madrid',
    current: { time: fetchedAt, temperature: 6 },
    hourly: [{ time: fetchedAt, temperature: 6 }],
    daily: [{ time: fetchedAt, max: 12, sunrise: fetchedAt - 60_000, sunset: null }],
    rain: [{ start: fetchedAt, end: fetchedAt + 900_000, amount: 0 }],
  };
}

test('guarda y recupera preferencias admitidas, ubicaciones y alertas', () => {
  const place = {name: 'Ushuaia', latitude: -54.807, longitude: -68.307, region: 'Tierra del Fuego', countryCode: 'AR', timezone: 'America/Argentina/Ushuaia', id: 3833367};
  const settings = {
    ...DEFAULT_SETTINGS,
    location: place, favorites: [place], interval: 5, hourCycle: 'h12', windUnit: 'm/s',
    theme: 'schedule', nightStart: '23:30', station: true, wakeLock: false, rainThreshold: 0.25,
    modules: {...DEFAULT_SETTINGS.modules, rain: false}, alerts: {rainSoon: false, rainIntensity: 23},
  };
  assert.equal(saveSettings(settings), true);
  assert.deepEqual(loadSettings(), settings);
});

test('las preferencias inválidas conservan valores predeterminados utilizables', () => {
  localStorage.setItem(settingsKey, JSON.stringify({
    location: {name: 'Sin longitud', latitude: 2}, favorites: [null, {name: 'Cerca', latitude: 2, longitude: 2, region: {}}],
    temperatureUnit: 'c', windUnit: [], interval: 0, hourCycle: 'otro', nightStart: '99:10',
    station: 'sí', rainThreshold: -1, modules: {rain: 0, today: false}, alerts: {frost: null, rainMinutes: 45},
  }));
  const settings = loadSettings();
  assert.deepEqual(settings.location, location);
  assert.deepEqual(settings.favorites, [{name: 'Cerca', latitude: 2, longitude: 2}]);
  for (const key of ['temperatureUnit', 'windUnit', 'interval', 'hourCycle', 'nightStart', 'station', 'rainThreshold']) {
    assert.equal(settings[key], DEFAULT_SETTINGS[key]);
  }
  assert.deepEqual(settings.modules, {...DEFAULT_SETTINGS.modules, today: false});
  assert.deepEqual(settings.alerts, {rainMinutes: 45});
});

test('lee una previsión válida anterior a la visibilidad y conserva el dato nuevo cuando existe', () => {
  const previous = snapshot();
  assert.equal(saveWeather(location, previous), true);
  assert.deepEqual(readWeather(location), previous);
  const current = {...previous, current: {...previous.current, visibility: 1_200, visibilityTime: previous.current.time, visibilitySource: 'current'}};
  assert.equal(saveWeather(location, current), true);
  assert.deepEqual(readWeather(location), current);
});

test('descarta marcas de tiempo dañadas y series que la interfaz no puede utilizar', () => {
  const expectRejected = weather => {
    localStorage.setItem(weatherKey, JSON.stringify({[locationKey(location)]: weather}));
    assert.equal(readWeather(location), null);
  };
  expectRejected({...snapshot(), fetchedAt: 1e20});
  expectRejected({...snapshot(), fetchedAt: Date.now() + 60_000});
  expectRejected({...snapshot(), daily: [null]});
  expectRejected({...snapshot(), hourly: []});
  expectRejected({...snapshot(), rain: [{start: 'no válido', end: Date.now()}]});
  const badTime = snapshot();
  badTime.daily[0].sunrise = 1e20;
  expectRejected(badTime);
});

test('permite guardar tras una entrada dañada y conserva las cinco ubicaciones más recientes', () => {
  localStorage.setItem(weatherKey, JSON.stringify({dañada: null}));
  const now = Date.now();
  const places = Array.from({length: 6}, (_, index) => ({...location, latitude: index}));
  for (const [index, place] of places.entries()) assert.equal(saveWeather(place, snapshot(now - (10 - index) * 1000)), true);
  assert.equal(readWeather(places[0]), null);
  assert.equal(readWeather(places[5]).fetchedAt, now - 5_000);
  assert.equal(Object.keys(JSON.parse(localStorage.getItem(weatherKey))).length, 5);
});

test('devuelve el fallo de escritura sin impedir cargar la aplicación', () => {
  localStorage.setItem = () => { throw new Error('Cuota agotada'); };
  assert.equal(saveSettings(DEFAULT_SETTINGS), false);
  assert.equal(saveWeather(location, snapshot()), false);
  assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
});
