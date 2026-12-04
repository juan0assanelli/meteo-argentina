import { openMeteoProvider, windDirection } from './weather.js';
import { icon, weatherIcon, weatherLabel } from './icons.js';
import { renderRain, renderTemperature, renderDaily, updateChartTime } from './charts.js';
import { mountRadar } from './radar.js';
import { renderAlerts } from './alerts.js';
import { createStation, timeZoneFor } from './station.js';
import { loadSettings, saveSettings, locationKey, readWeather, saveWeather } from './storage.js';

const views = new Set(['inicio', 'detalle', 'radar', 'alertas', 'ajustes']);
const settings = loadSettings();
const station = createStation();
const app = document.querySelector('#app');
const hero = document.querySelector('#hero');
const main = document.querySelector('#main');
const sources = document.querySelector('#sources');

let weather = readWeather(settings.location);
let route = currentRoute();
let weatherError = '';
let storageError = '';
let cacheError = '';
let pending = false;
let retryCount = 0;
let retryTimer;
let refreshAt = 0;
let request;
let clearView;
let clockID = '';
let displayedDay;
let rainRange = 6;
let temperatureRange = 24;
let installPrompt;
let waitingWorker;
let updating = false;

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const finite = value => Number.isFinite(value);
const number = (value, digits = 0) => finite(value) ? new Intl.NumberFormat('es-ES', {maximumFractionDigits: digits}).format(value) : '—';
const localTimeZone = () => timeZoneFor(weather, settings.location);
const temperatureNumber = value => number(finite(value) && settings.temperatureUnit === 'fahrenheit' ? value * 1.8 + 32 : value);
const temperatureSymbol = () => settings.temperatureUnit === 'fahrenheit' ? 'F' : 'C';
const temperatureText = value => finite(value) ? `${temperatureNumber(value)}°${temperatureSymbol()}` : '—';
const wind = value => finite(value) ? `${number(value * ({'km/h': 1, mph: 0.621371, 'm/s': 1 / 3.6}[settings.windUnit] ?? 1), settings.windUnit === 'm/s' ? 1 : 0)} ${settings.windUnit}` : '—';
const percentage = value => finite(value) ? `${number(value)} %` : '—';

function time(value, options = {}) {
  if (!finite(value)) return '—';
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: localTimeZone(), hour: '2-digit', minute: '2-digit', hourCycle: settings.hourCycle, ...options,
  }).format(value);
}

function localDay(value) {
  return new Intl.DateTimeFormat('en-CA', {timeZone: localTimeZone(), dateStyle: 'short'}).format(value);
}

function today(now = Date.now()) {
  const day = localDay(now);
  return weather?.daily.find(item => localDay(item.time) === day);
}

function locationName(location = settings.location) {
  const locality = [location.name, location.region].filter(Boolean).join(', ');
  return locality || 'Ubicación seleccionada';
}

function currentRoute() {
  const hash = location.hash.slice(1);
  return views.has(hash) ? hash : 'inicio';
}

function chartOptions() {
  return {
    now: Date.now(),
    timeZone: localTimeZone(),
    rainThreshold: settings.rainThreshold,
    temperatureUnit: settings.temperatureUnit,
    precipitationUnit: settings.precipitationUnit,
    windUnit: settings.windUnit,
    hourCycle: settings.hourCycle,
  };
}

function status() {
  if (!navigator.onLine) return {type: 'offline', label: 'Sin conexión'};
  if (weatherError) return {type: 'stale', label: weather ? 'Datos desactualizados' : 'Datos no disponibles'};
  if (!weather) return {type: 'loading', label: 'Consultando el tiempo'};
  if (Date.now() - weather.fetchedAt > Math.max(settings.interval * 2, 45) * 60_000) {
    return {type: 'stale', label: 'Datos desactualizados'};
  }
  return {type: 'live', label: 'Datos del modelo'};
}

function renderHero() {
  const active = hero.contains(document.activeElement) ? document.activeElement.dataset.heroFocus : '';
  const current = weather?.current;
  const day = today();
  const dataStatus = status();
  const atHome = route === 'inicio';
  displayedDay = localDay(Date.now());
  const rays = Array.from({length: 24}, (_, index) => `<path d="M0 -9 0 -18" transform="rotate(${index * 15})"/>`).join('');
  hero.innerHTML = `
    <div class="flag-ribbon" aria-hidden="true">
      <svg viewBox="0 0 1200 100" preserveAspectRatio="none" focusable="false">
        <path d="M0 0h1200v23c-150 17-265-22-392 4-104 21-163 53-251 51C402 72 298 9 166 24 95 33 46 39 0 28Z" fill="#74acdf" opacity=".96"/>
        <path d="M0 0h1200v8c-132 10-260-21-387-1C701 25 657 63 555 60 433 56 333 4 222 1 124-2 51 24 0 16Z" fill="#fff" opacity=".96"/>
      </svg>
      <svg class="flag-sun" viewBox="0 0 44 44" width="44" height="44" focusable="false">
        <g transform="translate(22 22)" fill="none" stroke="#d88a08" stroke-width="1.2" stroke-linecap="round">${rays}<circle r="8" fill="#f6b40e"/><path d="m-4-1 1-1 2 1m2 0 2-1 1 1M0-1l-1 3h2m-3 1c1 1 3 1 4 0"/></g>
      </svg>
    </div>
    <div class="hero-top">
      <div class="brand"><span class="brand-mark">${icon('sun', 19)}</span><span>Meteo Argentina</span></div>
      <div class="hero-tools">
        <div class="hero-time"><span id="clock-date" class="clock-date"></span><span class="clock">${icon('clock', 17)}<time id="clock"></time></span></div>
        <div class="hero-actions">
          <button type="button" class="hero-action" data-refresh data-hero-focus="refresh" aria-label="Actualizar previsión" title="Actualizar previsión" aria-disabled="${pending || !navigator.onLine}">${icon('refresh', 20)}</button>
          <button type="button" class="hero-action" data-route="${atHome ? 'ajustes' : 'inicio'}" data-hero-focus="navigation" aria-label="${atHome ? 'Abrir ajustes' : 'Volver a inicio'}" title="${atHome ? 'Ajustes' : 'Inicio'}">${icon(atHome ? 'settings' : 'home', 20)}</button>
        </div>
      </div>
    </div>
    <div class="hero-content">
      <div class="hero-reading">
        <button class="location-line" type="button" data-route="ajustes" data-hero-focus="location" aria-label="Cambiar ubicación. ${escape(locationName())}">${icon('pin', 19)}<span>${escape(locationName())}</span>${icon('chevron-down', 16)}</button>
        <div class="hero-temperature"><span class="temperature">${temperatureNumber(current?.temperature)}${finite(current?.temperature) ? `<small>°${temperatureSymbol()}</small>` : ''}</span>${current ? weatherIcon(current.weatherCode, {night: current.isDay === false, size: 118}) : ''}</div>
        <div class="hero-extrema"><span>Máx. <strong>${temperatureText(day?.max)}</strong></span><span>Mín. <strong>${temperatureText(day?.min)}</strong></span></div>
      </div>
      <div class="hero-condition">
        <strong class="condition">${current ? weatherLabel(current.weatherCode) : 'Tiempo actual'}</strong>
        <span class="feels-like">Sensación térmica <strong>${temperatureText(current?.feelsLike)}</strong></span>
        <div class="weather-freshness" data-status="${dataStatus.type}" role="status">${icon(dataStatus.type === 'offline' ? 'wifi-off' : 'refresh', 14)}<span>${pending && dataStatus.type === 'live' ? 'Actualizando' : dataStatus.label}${weather ? ` · <time title="Última actualización" datetime="${new Date(weather.fetchedAt).toISOString()}">${time(weather.fetchedAt, {day: 'numeric', month: 'short'})}</time>` : ''}</span></div>
      </div>
    </div>
    ${settings.station ? `<button type="button" class="station-exit" data-exit-station data-hero-focus="exit">${icon('x', 16)} Salir del modo estación</button>` : ''}`;

  clockID = '';
  updateClock();
  if (active) hero.querySelector(`[data-hero-focus="${active}"]`)?.focus({preventScroll: true});
}

function renderSources() {
  sources.innerHTML = `<span>Pronóstico de <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Localidades de <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a></span>
    <a href="https://commons.wikimedia.org/wiki/File:VistadelLagoNahuelHuapi.jpg" target="_blank" rel="noopener">Nahuel Huapi · Ezarate · CC BY-SA 3.0</a>`;
}

function metric(name, value, label, note) {
  return `<article class="metric-card" data-metric="${name}"><span class="metric-icon">${icon(name, 26)}</span><div class="metric-text">
    <strong class="metric-value">${value}</strong><span class="metric-label">${label}</span><span class="metric-note">${note}</span>
  </div></article>`;
}

function metricsMarkup() {
  const current = weather?.current;
  const day = today();
  const direction = windDirection(current?.windDirection);
  const pressure = current?.pressure;
  const pressureText = finite(pressure) ? `${number(settings.pressureUnit === 'inHg' ? pressure / 33.8638867 : pressure, settings.pressureUnit === 'inHg' ? 2 : 0)} ${settings.pressureUnit}` : '—';
  const uv = current?.uvIndex;
  return `<section class="metrics-grid" aria-label="Condiciones actuales">
    ${metric('droplet', percentage(current?.humidity), 'Humedad', 'Relativa')}
    ${metric('wind', wind(current?.windSpeed), `Viento${direction && direction !== '—' ? ` (${escape(direction)})` : ''}`, `Ráfagas ${wind(current?.windGust)}`)}
    ${metric('gauge', pressureText, 'Presión', 'Nivel del mar')}
    ${metric('sun', number(uv, 1), 'Índice UV', finite(day?.uvIndex) ? `Máx. ${number(day.uvIndex, 1)} hoy` : 'Intensidad solar')}
  </section>`;
}

function hourlyStripMarkup() {
  const upcoming = weather.hourly
    .filter(hour => hour.time >= Date.now() - 3_600_000 && finite(hour.temperature))
    .slice(0, 6);
  if (!upcoming.length) return '';
  return `<section class="hourly-strip" aria-labelledby="hourly-strip-title">
    <div class="section-heading">${icon('clock', 22)}<h2 id="hourly-strip-title">Pronóstico por hora</h2></div>
    <div class="hourly-strip-list">
      ${upcoming.map(hour => `<div class="hourly-strip-item">
        <time datetime="${new Date(hour.time).toISOString()}">${time(hour.time)}</time>
        ${weatherIcon(hour.weatherCode, {night: hour.isDay === false, size: 37})}
        <strong>${temperatureText(hour.temperature)}</strong>
      </div>`).join('')}
    </div>
  </section>`;
}

function daylightDuration(day) {
  if (!finite(day?.sunrise) || !finite(day?.sunset) || day.sunset < day.sunrise) return '—';
  const minutes = Math.round((day.sunset - day.sunrise) / 60_000);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function todayMarkup() {
  const daily = today();
  const current = weather?.current;
  const visibilityMeters = current?.visibility;
  const visibility = !finite(visibilityMeters) ? '—' : visibilityMeters < 1_000
    ? `${number(visibilityMeters)} m` : `${number(visibilityMeters / 1_000, 1)} km`;
  const visibilityLabel = current?.visibilitySource === 'hourly' ? `Visibilidad · ${time(current.visibilityTime)}` : 'Visibilidad';
  return `<section class="today-card" aria-labelledby="today-title">
    <div class="section-heading">${icon('sun', 23)}<h2 id="today-title">Luz solar y visibilidad</h2></div>
    <div class="today-grid">
      <div class="today-reading">${icon('sunrise', 21)}<span>Amanecer</span><strong>${time(daily?.sunrise)}</strong></div>
      <div class="today-reading">${icon('sunset', 21)}<span>Atardecer</span><strong>${time(daily?.sunset)}</strong></div>
      <div class="today-reading">${icon('clock', 21)}<span>Duración del día</span><strong>${daylightDuration(daily)}</strong></div>
      <div class="today-reading">${icon('eye', 21)}<span>${visibilityLabel}</span><strong>${visibility}</strong></div>
    </div>
  </section>`;
}

function noticeMarkup() {
  if (!weatherError && navigator.onLine && !storageError && !cacheError && status().type !== 'stale') return '';
  const message = weatherError || (!navigator.onLine
    ? weather ? 'Sin conexión. Se conserva la última previsión de esta ubicación.' : 'Sin conexión y sin una previsión guardada para esta ubicación.'
    : weather && status().type === 'stale' ? 'La previsión guardada puede estar desactualizada.' : '');
  return `<div class="notice" role="status">${icon('wifi-off', 19)}<span>${escape([message, storageError, cacheError].filter(Boolean).join(' '))}</span>
    ${navigator.onLine && message ? `<button type="button" class="action-button" data-refresh ${pending ? 'disabled' : ''}>Reintentar</button>` : ''}</div>`;
}

function emptyMarkup() {
  const title = pending ? 'Consultando el tiempo' : 'Previsión no disponible';
  const detail = pending ? 'Cargando la previsión de Open-Meteo para esta ubicación.' : 'La estación necesita una primera actualización para guardar la previsión sin conexión.';
  return `<section class="empty-state">${icon('cloud-rain', 34)}<h2>${title}</h2><p>${detail}</p>
    ${pending ? '' : '<button type="button" class="action-button" data-refresh>Actualizar</button>'}</section>`;
}

function mountWeatherViews(detail) {
  const modules = settings.modules;
  const hasMain = detail || modules.rain || modules.temperature;
  const hasAside = detail || modules.today || modules.daily;
  main.innerHTML = `${noticeMarkup()}
    ${detail ? `<div class="page-heading">${icon('chart', 28)}<h1>Detalle meteorológico</h1></div>` : ''}
    ${!detail && weather && modules.temperature ? hourlyStripMarkup() : ''}
    ${detail || modules.metrics ? metricsMarkup() : ''}
    ${weather ? `<div class="dashboard-grid ${hasMain && hasAside ? '' : 'dashboard-single'}">
      ${hasMain ? `<div class="dashboard-main">
        ${detail || modules.rain ? '<div id="rain-panel"></div>' : ''}
        ${detail || modules.temperature ? '<div id="temperature-panel"></div>' : ''}
      </div>` : ''}
      ${hasAside ? `<div class="dashboard-aside">
        ${detail || modules.daily ? '<div id="daily-panel"></div>' : ''}
        ${detail || modules.today ? todayMarkup() : ''}
      </div>` : ''}
    </div>` : emptyMarkup()}`;

  if (!weather) return;
  const rain = document.querySelector('#rain-panel');
  const thermal = document.querySelector('#temperature-panel');
  const daily = document.querySelector('#daily-panel');
  if (rain) renderRain(rain, weather, {...chartOptions(), compact: !detail, range: rainRange, onRangeChange: range => { rainRange = range; }});
  if (thermal) renderTemperature(thermal, weather, {...chartOptions(), compact: !detail, range: temperatureRange, onRangeChange: range => { temperatureRange = range; }});
  if (daily) renderDaily(daily, weather, {...chartOptions(), compact: !detail});
}

function pageHeading(heading, glyph) {
  return `<div class="page-heading">${icon(glyph, 28)}<h1>${heading}</h1></div>`;
}

function renderView() {
  if (typeof clearView === 'function') clearView();
  clearView = null;
  app.dataset.route = route;
  if (route === 'inicio' || route === 'detalle') {
    mountWeatherViews(route === 'detalle');
  } else if (route === 'ajustes') {
    renderSettings();
  } else if (route === 'radar') {
    main.innerHTML = '<div id="radar-panel"></div>';
    clearView = mountRadar(document.querySelector('#radar-panel'), {location: settings.location, timeZone: localTimeZone(), hourCycle: settings.hourCycle});
  } else if (route === 'alertas') {
    main.innerHTML = `${pageHeading('Alertas meteorológicas', 'bell')}<div id="alerts-panel"></div>`;
    renderAlerts(document.querySelector('#alerts-panel'), {
      weather, location: settings.location, timeZone: localTimeZone(),
      settings: settings.alerts, rainThreshold: settings.rainThreshold, formatting: chartOptions(),
      onChange: next => {
        settings.alerts = next;
        persist();
      },
    });
  }
}

function updateClock() {
  const now = Date.now();
  const newLabel = time(now);
  const minute = `${localDay(now)} ${newLabel}`;
  if (minute !== clockID) {
    const clock = document.querySelector('#clock');
    const date = document.querySelector('#clock-date');
    if (clock && date) {
      clock.textContent = newLabel;
      clock.dateTime = new Date(now).toISOString();
      date.textContent = new Intl.DateTimeFormat('es-ES', {timeZone: localTimeZone(), weekday: 'short', day: 'numeric', month: 'short'}).format(now);
    }
    clockID = minute;
    updateChartTime(now, main);
  }
  station.apply(settings, weather, now);
}

function tick() {
  if (localDay(Date.now()) !== displayedDay) renderData();
  else updateClock();
}

function scheduleClockTick() {
  setTimeout(() => {
    tick();
    scheduleClockTick();
  }, 10_000 - (Date.now() % 10_000));
}

function persist() {
  storageError = saveSettings(settings) ? '' : 'Este navegador no pudo guardar las preferencias.';
  return !storageError;
}

function renderData({resetView = false} = {}) {
  renderHero();
  if (resetView || route === 'inicio' || route === 'detalle' || route === 'alertas') renderView();
}

function selectRoute(id, {focus = false} = {}) {
  if (!views.has(id) || route === id) return;
  route = id;
  history.pushState(null, '', `#${id}`);
  renderData({resetView: true});
  window.scrollTo(0, 0);
  if (focus) main.focus({preventScroll: true});
}

function setLocation(next) {
  settings.location = next;
  persist();
  weather = readWeather(next);
  weatherError = '';
  cacheError = '';
  retryCount = 0;
  if (route === 'inicio') {
    renderData({resetView: true});
  } else {
    selectRoute('inicio', {focus: true});
  }
  void refreshWeather({replace: true});
}

function scheduleRefresh(delay) {
  clearTimeout(retryTimer);
  refreshAt = Date.now() + delay;
  retryTimer = setTimeout(() => {
    if (document.visibilityState === 'visible') void refreshWeather();
  }, delay);
}

async function refreshWeather({replace = false} = {}) {
  if (request && !replace) return;
  if (replace) request?.abort();
  clearTimeout(retryTimer);
  if (!navigator.onLine) {
    request = null;
    pending = false;
    renderData();
    return;
  }

  const controller = new AbortController();
  request = controller;
  const {signal} = controller;
  const locationAtRequest = settings.location;
  const timeLimit = setTimeout(() => controller.abort(new DOMException('Tiempo de conexión agotado', 'TimeoutError')), 18_000);
  pending = true;
  if (weather) renderHero();
  else renderData();

  try {
    const forecast = await openMeteoProvider.getForecast(locationAtRequest, {signal});
    if (request !== controller) return;
    weather = forecast;
    if (settings.location.timezone !== forecast.timezone) {
      settings.location = {...settings.location, timezone: forecast.timezone};
      persist();
    }
    weatherError = '';
    retryCount = 0;
    pending = false;
    cacheError = saveWeather(settings.location, weather) ? '' : 'El navegador no pudo guardar esta previsión para usarla sin conexión.';
    renderData();
  } catch (error) {
    if (request !== controller) return;
    weatherError = navigator.onLine
      ? weather ? 'Open-Meteo no respondió. Se muestra la última previsión guardada.' : 'No se pudo consultar la previsión de Open-Meteo.'
      : '';
    retryCount += 1;
    pending = false;
    console.warn('Consulta meteorológica', error.name);
    renderData();
  } finally {
    clearTimeout(timeLimit);
    if (request === controller) {
      request = null;
      pending = false;
      if (navigator.onLine) {
        const delay = retryCount ? Math.min(settings.interval * 60_000, 30_000 * 2 ** (retryCount - 1)) : settings.interval * 60_000;
        scheduleRefresh(delay);
      }
    }
  }
}

function selectField(label, key, options) {
  return `<label class="field"><span id="label-${key}">${label}</span><select data-setting="${key}" aria-labelledby="label-${key}">
    ${options.map(([value, name]) => `<option value="${value}" ${String(settings[key]) === String(value) ? 'selected' : ''}>${name}</option>`).join('')}
  </select></label>`;
}

function valueField(label, key, type, extra = '') {
  return `<label class="field"><span>${label}</span><input type="${type}" value="${escape(settings[key])}" data-setting="${key}" ${extra}></label>`;
}

function checkField(label, key, checked, isModule = false) {
  return `<label class="check-option"><input type="checkbox" ${isModule ? 'data-module' : 'data-setting'}="${key}" ${checked ? 'checked' : ''}><span>${label}</span></label>`;
}

function renderSettings() {
  const activeFavorite = settings.favorites.some(item => locationKey(item) === locationKey(settings.location));
  main.innerHTML = `${pageHeading('Ajustes', 'settings')}
    <div class="settings-grid">
      <section class="settings-card">
        <h2>Ubicación</h2>
        <p class="settings-current">${icon('pin', 19)} <strong>${escape(locationName())}</strong> · ${escape(localTimeZone())}</p>
        <form id="search-location" class="location-form">
          <label class="field"><span>Buscar por localidad</span><input name="query" type="search" minlength="2" maxlength="100" placeholder="Ej. Bilbao, Bariloche" required></label>
          <button type="submit" class="action-button">${icon('search', 18)} Buscar</button>
        </form>
        <div id="search-results" class="favorite-list"></div>
        <details class="coordinate-details">
          <summary>Introducir coordenadas</summary>
          <form id="coordinates-form">
            <div class="field-grid">
              <label class="field"><span>Latitud</span><input name="latitude" type="number" step="any" min="-90" max="90" value="${settings.location.latitude}" required></label>
              <label class="field"><span>Longitud</span><input name="longitude" type="number" step="any" min="-180" max="180" value="${settings.location.longitude}" required></label>
            </div>
            <label class="field"><span>Nombre de la ubicación (opcional)</span><input name="name" maxlength="80"></label>
            <button type="submit" class="action-button">Usar estas coordenadas</button>
          </form>
        </details>
        <div class="button-row">
          <button type="button" class="action-button" data-locate>${icon('crosshair', 18)} Detectar mi ubicación</button>
          <button type="button" class="action-button" data-add-favorite ${activeFavorite ? 'disabled' : ''}>${icon('star', 17)} ${activeFavorite ? 'Guardada en favoritas' : 'Guardar como favorita'}</button>
        </div>
        <p id="location-status" class="settings-status" role="status"></p>
        <h3>Favoritas</h3>
        <ul class="favorite-list">
          ${settings.favorites.map((item, index) => `<li><button type="button" class="favorite-select" data-favorite="${index}">${escape(locationName(item))}</button>
            <button type="button" class="icon-button" data-remove-favorite="${index}" aria-label="Quitar ${escape(locationName(item))} de favoritas">${icon('x', 18)}</button></li>`).join('') || '<li>Sin ubicaciones favoritas.</li>'}
        </ul>
      </section>

      <section class="settings-card">
        <h2>Unidades y actualización</h2>
        <div class="field-grid">
          ${selectField('Temperatura', 'temperatureUnit', [['celsius', 'Grados Celsius (°C)'], ['fahrenheit', 'Grados Fahrenheit (°F)']])}
          ${selectField('Precipitación', 'precipitationUnit', [['mm', 'Milímetros (mm)'], ['in', 'Pulgadas (pulg)']])}
          ${selectField('Viento', 'windUnit', [['km/h', 'km/h'], ['m/s', 'm/s'], ['mph', 'mph']])}
          ${selectField('Presión', 'pressureUnit', [['hPa', 'Hectopascales (hPa)'], ['inHg', 'Pulgadas de mercurio (inHg)']])}
          ${selectField('Actualizar cada', 'interval', [[5, '5 minutos'], [10, '10 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '60 minutos']])}
          ${selectField('Formato horario', 'hourCycle', [['h23', '24 horas'], ['h12', '12 horas']])}
          ${valueField('Umbral de episodio (mm por intervalo)', 'rainThreshold', 'number', 'min="0.01" max="30" step="0.01" required')}
        </div>
        <p>La duración del intervalo depende de la resolución de la fuente.</p>
        <button type="button" class="action-button" data-refresh>${icon('refresh', 17)} Actualizar ahora</button>
      </section>

      <section class="settings-card">
        <h2>Pantalla y modo nocturno</h2>
        <div class="field-grid">
          ${selectField('Tema', 'theme', [['system', 'Según el sistema'], ['light', 'Claro'], ['dark', 'Nocturno'], ['schedule', 'Nocturno por horario'], ['sun', 'Según amanecer y atardecer']])}
          ${selectField('Escala de texto', 'textScale', [[90, '90 %'], [100, '100 %'], [110, '110 %'], [125, '125 %'], [150, '150 %']])}
          ${selectField('Orientación preferida', 'orientation', [['auto', 'Automática'], ['portrait', 'Vertical'], ['landscape', 'Horizontal']])}
          ${valueField('Inicio del modo nocturno', 'nightStart', 'time', 'required')}
          ${valueField('Fin del modo nocturno', 'nightEnd', 'time', 'required')}
        </div>
        ${checkField('Atenuar la interfaz en modo nocturno', 'dimAtNight', settings.dimAtNight)}
        <p>Si faltan datos de amanecer y atardecer se usa el horario nocturno configurado.</p>
      </section>

      <section class="settings-card">
        <h2>Estación permanente</h2>
        ${checkField('Mantener la pantalla encendida', 'wakeLock', settings.wakeLock)}
        ${checkField('Activar horario de descanso', 'rest', settings.rest)}
        <div class="field-grid">
          ${valueField('Inicio del descanso', 'restStart', 'time', 'required')}
          ${valueField('Fin del descanso', 'restEnd', 'time', 'required')}
        </div>
        <p>Durante el descanso se atenúa la interfaz y Android puede apagar la pantalla. Puedes ajustar el brillo físico desde el dispositivo.</p>
        <div class="button-row">
          <button type="button" class="action-button primary-action" data-start-station>${icon('fullscreen', 18)} Activar modo estación</button>
          <button type="button" class="action-button" data-fullscreen>${icon('fullscreen', 18)} Pantalla completa</button>
        </div>
        <p id="screen-status" class="settings-status" role="status"></p>
      </section>

      <section class="settings-card">
        <h2>Módulos en Inicio</h2>
        ${checkField('Condiciones actuales', 'metrics', settings.modules.metrics, true)}
        ${checkField('Lluvia en detalle', 'rain', settings.modules.rain, true)}
        ${checkField('Temperatura por horas', 'temperature', settings.modules.temperature, true)}
        ${checkField('Luz solar y visibilidad', 'today', settings.modules.today, true)}
        ${checkField('Próximos días', 'daily', settings.modules.daily, true)}
        <div class="button-row">
          <button type="button" class="action-button" data-route="detalle">${icon('chart', 18)} Detalle por horas</button>
          <button type="button" class="action-button" data-route="radar">${icon('radar', 18)} Radar observado</button>
          <button type="button" class="action-button" data-route="alertas">${icon('bell', 18)} Alertas</button>
        </div>
      </section>

      <section class="settings-card">
        <h2>Aplicación</h2>
        <p>Para instalarla en Android, abre el menú de Chrome y elige «Instalar aplicación» o «Añadir a pantalla de inicio».</p>
        <div class="button-row">
          ${installPrompt ? `<button type="button" class="action-button" data-install>${icon('download', 18)} Instalar Meteo Argentina</button>` : ''}
          ${waitingWorker ? `<button type="button" class="action-button" data-update>${icon('refresh', 18)} Aplicar actualización</button>` : ''}
        </div>
        <p id="save-status" class="settings-status" role="status">${escape(storageError || 'Las preferencias se guardan en este dispositivo.')}</p>
      </section>
    </div>`;

  const locationStatus = main.querySelector('#location-status');
  const results = main.querySelector('#search-results');
  let searchRequest;
  clearView = () => searchRequest?.abort();

  main.querySelector('#search-location').addEventListener('submit', async event => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get('query').trim();
    if (query.length < 2) {
      locationStatus.textContent = 'Escribe al menos dos caracteres.';
      return;
    }
    searchRequest?.abort();
    const controller = new AbortController();
    searchRequest = controller;
    const timeout = setTimeout(() => controller.abort(new DOMException('Tiempo agotado', 'TimeoutError')), 12_000);
    locationStatus.textContent = 'Buscando localidades…';
    results.replaceChildren();

    try {
      const locations = await openMeteoProvider.searchLocations(query, {signal: controller.signal});
      if (searchRequest !== controller || !results.isConnected) return;
      if (!locations.length) {
        locationStatus.textContent = 'No se encontraron localidades.';
        return;
      }
      locationStatus.textContent = 'Selecciona una localidad.';
      const list = document.createElement('ul');
      list.className = 'favorite-list';
      for (const found of locations) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'favorite-select';
        button.textContent = [locationName(found), found.country].filter(Boolean).join(' · ');
        button.addEventListener('click', () => setLocation(found));
        item.append(button);
        list.append(item);
      }
      results.replaceChildren(list);
    } catch (error) {
      if (searchRequest === controller && results.isConnected && error.name !== 'AbortError') {
        locationStatus.textContent = 'La búsqueda no está disponible. Puedes introducir coordenadas.';
      }
    } finally {
      clearTimeout(timeout);
    }
  });

  main.querySelector('#coordinates-form').addEventListener('submit', event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const latitude = Number(values.get('latitude'));
    const longitude = Number(values.get('longitude'));
    if (!finite(latitude) || !finite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return;
    const name = values.get('name').trim() || `${number(latitude, 3)}°, ${number(longitude, 3)}°`;
    setLocation({name, latitude, longitude});
  });
}

function updateSetting(target) {
  const key = target.dataset.setting;
  if (!target.checkValidity()) {
    target.reportValidity();
    target.value = settings[key];
    return;
  }
  if (target.type === 'checkbox') {
    settings[key] = target.checked;
  } else if (['interval', 'textScale', 'rainThreshold'].includes(key)) {
    settings[key] = Number(target.value);
  } else {
    settings[key] = target.value;
  }
  persist();
  const statusText = main.querySelector('#save-status');
  if (statusText) statusText.textContent = storageError || 'Preferencias guardadas.';
  if (key === 'interval') scheduleRefresh(settings.interval * 60_000);
  updateClock();
  renderHero();
}

app.addEventListener('change', event => {
  const {target} = event;
  if (target.dataset.setting) updateSetting(target);
  if (target.dataset.module) {
    settings.modules[target.dataset.module] = target.checked;
    persist();
    const statusText = main.querySelector('#save-status');
    if (statusText) statusText.textContent = storageError || 'Preferencias guardadas.';
  }
});

document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});

app.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {dataset} = button;
  if (dataset.route) {
    selectRoute(dataset.route, {focus: true});
  } else if ('refresh' in dataset) {
    if (!navigator.onLine) {
      const screenStatus = main.querySelector('#save-status');
      if (screenStatus) screenStatus.textContent = 'Sin conexión. La previsión se actualizará al recuperar Internet.';
      return;
    }
    if (!request) {
      button.disabled = true;
      await refreshWeather();
      if (button.isConnected) {
        button.disabled = false;
        const screenStatus = main.querySelector('#save-status');
        if (screenStatus) screenStatus.textContent = weatherError || 'Previsión actualizada.';
      }
    }
  } else if ('locate' in dataset) {
    const locationStatus = main.querySelector('#location-status');
    if (!navigator.geolocation) {
      locationStatus.textContent = 'El navegador no permite acceder a la ubicación.';
      return;
    }
    locationStatus.textContent = 'Solicitando permiso para usar tu ubicación…';
    button.disabled = true;
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (locationStatus.isConnected) setLocation({
        name: 'Ubicación del dispositivo',
        latitude: Number(coords.latitude.toFixed(3)),
        longitude: Number(coords.longitude.toFixed(3)),
      });
    }, () => {
      if (locationStatus.isConnected) {
        button.disabled = false;
        locationStatus.textContent = 'No se pudo acceder a la ubicación. Puedes buscar una localidad o introducir coordenadas.';
      }
    }, {timeout: 15_000, maximumAge: 300_000});
  } else if ('addFavorite' in dataset) {
    if (!settings.favorites.some(item => locationKey(item) === locationKey(settings.location))) {
      settings.favorites.push({...settings.location});
      persist();
      renderView();
    }
  } else if (dataset.favorite !== undefined) {
    const favorite = settings.favorites[Number(dataset.favorite)];
    if (favorite) setLocation(favorite);
  } else if (dataset.removeFavorite !== undefined) {
    settings.favorites.splice(Number(dataset.removeFavorite), 1);
    persist();
    renderView();
  } else if ('fullscreen' in dataset) {
    const screenStatus = main.querySelector('#screen-status');
    const message = await station.fullscreen(settings.orientation);
    if (screenStatus?.isConnected) screenStatus.textContent = message;
  } else if ('startStation' in dataset) {
    const full = station.fullscreen(settings.orientation);
    settings.station = true;
    persist();
    selectRoute('inicio');
    const message = await full;
    if (message && settings.station) {
      const note = document.createElement('p');
      note.className = 'station-message';
      note.setAttribute('role', 'status');
      note.textContent = message;
      hero.append(note);
    }
  } else if ('exitStation' in dataset) {
    settings.station = false;
    persist();
    station.exitFullscreen();
    renderHero();
    hero.querySelector('[data-hero-focus="navigation"]')?.focus({preventScroll: true});
  } else if ('install' in dataset && installPrompt) {
    const prompt = installPrompt;
    installPrompt = null;
    await prompt.prompt();
    if (route === 'ajustes') renderView();
  } else if ('update' in dataset && waitingWorker) {
    updating = true;
    waitingWorker.postMessage({type: 'SKIP_WAITING'});
  }
});

window.addEventListener('hashchange', () => {
  const next = currentRoute();
  if (next === route) return;
  route = next;
  renderData({resetView: true});
  window.scrollTo(0, 0);
});

window.addEventListener('offline', () => {
  clearTimeout(retryTimer);
  const old = request;
  request = null;
  pending = false;
  old?.abort();
  weatherError = '';
  renderData();
});

window.addEventListener('online', () => {
  retryCount = 0;
  if (document.visibilityState === 'visible') void refreshWeather();
  else scheduleRefresh(0);
});

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  if (route === 'ajustes') renderView();
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  if (route === 'ajustes') renderView();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    tick();
    if (navigator.onLine && Date.now() >= refreshAt) void refreshWeather();
  }
});

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateClock);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(registration => {
    function showUpdate() {
      if (!registration.waiting || !navigator.serviceWorker.controller) return;
      waitingWorker = registration.waiting;
      if (route === 'ajustes') renderView();
    }
    showUpdate();
    registration.addEventListener('updatefound', () => {
      registration.installing?.addEventListener('statechange', showUpdate);
    });
  }).catch(error => console.warn('Modo sin conexión', error.name));
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) location.reload();
  });
}

renderSources();
const cacheWait = weather ? settings.interval * 60_000 - (Date.now() - weather.fetchedAt) : 0;
pending = navigator.onLine && cacheWait <= 0;
renderData({resetView: true});
scheduleClockTick();
if (navigator.onLine && cacheWait <= 0) void refreshWeather();
if (navigator.onLine && cacheWait > 0) scheduleRefresh(cacheWait);
