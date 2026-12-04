import assert from 'node:assert/strict';
import test from 'node:test';
import { getLocalAlerts } from '../src/alerts.js';

const now = Date.UTC(2026, 11, 4, 8);
const minute = 60_000;
const hour = 60 * minute;
const interval = (offset, amount) => ({
  start: now + offset * minute,
  end: now + (offset + 15) * minute,
  amount,
  intensity: amount * 4,
  probability: 70,
});
const forecast = {
  hourly: [
    { time: now + hour, temperature: 35 },
    { time: now + 3 * hour, temperature: -2 },
  ],
  rain: [
    interval(-15, 0), interval(0, 0), interval(15, 0), interval(30, 0.5), interval(45, 5), interval(60, 0),
  ],
};
const settings = {
  rainMinutes: 45,
  rainIntensity: 15,
  lowTemperature: true,
  lowThreshold: 1,
  highTemperature: true,
  highThreshold: 30,
};

test('ordena las alertas de lluvia, intensidad, calor, frío y heladas por hora prevista', () => {
  const alerts = getLocalAlerts(forecast, settings, now);
  assert.deepEqual(alerts.map(({ type }) => type), ['rain', 'heavy-rain', 'heat', 'low', 'frost']);
  assert.equal(alerts[0].time, now + 30 * minute);
  assert.equal(alerts[1].value, 20);
});

test('aplica las reglas desactivadas y el umbral configurable del episodio', () => {
  const disabled = { ...settings, rainSoon: false, highTemperature: false, frost: false };
  assert.deepEqual(getLocalAlerts(forecast, disabled, now).map(({ type }) => type), ['heavy-rain', 'low']);
  const alerts = getLocalAlerts(forecast, settings, now, { rainThreshold: 0.6 });
  assert.equal(alerts.find(({ type }) => type === 'rain').time, now + 45 * minute);
});

test('detecta un episodio en curso y omite alertas sin previsión vigente', () => {
  assert.equal(getLocalAlerts(forecast, settings, now + 31 * minute)[0].ongoing, true);
  assert.deepEqual(getLocalAlerts(forecast, settings, now + 25 * hour), []);
  assert.deepEqual(getLocalAlerts(null, settings, now), []);
});
