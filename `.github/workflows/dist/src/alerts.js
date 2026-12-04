import { analyzeRain, analyzeTemperature } from './weather.js';

export const DEFAULT_ALERTS = Object.freeze({
  rainSoon: true,
  rainMinutes: 60,
  heavyRain: true,
  rainIntensity: 15,
  lowTemperature: false,
  lowThreshold: 3,
  highTemperature: false,
  highThreshold: 32,
  frost: true,
  frostThreshold: 0,
});

const HOUR = 3600000;
const AEMET = 'https://www.aemet.es/es/eltiempo/prediccion/avisos';
const EUSKALMET = 'https://www.euskalmet.euskadi.eus/el-tiempo/meteoadversa-alertas/';
const METEOALARM = 'https://www.meteoalarm.org/';
const LIBREWXR = 'https://api.librewxr.net/v2/alerts';
const METEOGATE = 'https://api.meteogate.eu/warnings/collections/warnings/locations';
const OFFICIAL_CACHE_AGE = 15 * 60 * 1000;
const officialRequests = new Map();
const relayRequests = new Map();

const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const decimal = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

export function getLocalAlerts(weather, settings = {}, now = Date.now(), { rainThreshold = 0.1 } = {}) {
  if (!weather) return [];
  const config = { ...DEFAULT_ALERTS, ...settings };
  const alerts = [];
  if (config.rainSoon || config.heavyRain) {
    const rain = analyzeRain(weather, { now, hours: 24, threshold: rainThreshold });
    const episode = rain.nextEpisode;
    const lead = finite(config.rainMinutes, DEFAULT_ALERTS.rainMinutes);
    if (config.rainSoon && episode && episode.start <= now + lead * 60000) {
      alerts.push({ type: 'rain', time: episode.start, ongoing: episode.ongoing, startBounded: episode.startBounded });
    }
    const intensity = finite(config.rainIntensity, DEFAULT_ALERTS.rainIntensity);
    const heavy = config.heavyRain ? rain.intervals.find(interval => interval.intensity >= intensity) : null;
    if (heavy) alerts.push({ type: 'heavy-rain', time: Math.max(now, heavy.start), value: heavy.intensity });
  }

  if (config.lowTemperature || config.highTemperature || config.frost) {
    const predicted = analyzeTemperature(weather, { now, hours: 24 });
    const min = predicted.min;
    const max = predicted.max;
    if (config.lowTemperature && min && min.temperature <= finite(config.lowThreshold, DEFAULT_ALERTS.lowThreshold)) {
      alerts.push({ type: 'low', time: min.time, value: min.temperature });
    }
    if (config.highTemperature && max && max.temperature >= finite(config.highThreshold, DEFAULT_ALERTS.highThreshold)) {
      alerts.push({ type: 'heat', time: max.time, value: max.temperature });
    }
    if (config.frost && min && min.temperature <= finite(config.frostThreshold, DEFAULT_ALERTS.frostThreshold)) {
      alerts.push({ type: 'frost', time: min.time, value: min.temperature });
    }
  }

  return alerts.sort((a, b) => a.time - b.time);
}

function formatters(formatting, timeZone) {
  const fahrenheit = ['F', '°F', 'fahrenheit'].includes(formatting.temperatureUnit);
  const inches = ['in', 'inch', 'inches'].includes(formatting.precipitationUnit);
  const timeFormatter = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric', month: 'short',
    hour: 'numeric', minute: '2-digit',
    hourCycle: formatting.hourCycle === 'h12' || formatting.hourCycle === '12' ? 'h12' : 'h23',
    timeZone,
  });
  return {
    temperatureUnit: fahrenheit ? '°F' : '°C',
    rainUnit: inches ? 'in/h' : 'mm/h',
    temperature: (value) => fahrenheit ? value * 9 / 5 + 32 : value,
    rain: (value) => inches ? value / 25.4 : value,
    toCelsius: (value) => fahrenheit ? (value - 32) * 5 / 9 : value,
    toMillimetres: (value) => inches ? value * 25.4 : value,
    time: (value) => timeFormatter.format(value),
  };
}

function alertCopy(alert, format) {
  const when = format.time(alert.time);
  if (alert.type === 'rain') {
    return alert.ongoing
      ? ['Precipitación en curso según el modelo', 'El pronóstico indica un episodio de lluvia en esta franja.']
      : ['Se acerca un episodio de lluvia', alert.startBounded ? `Inicio estimado el ${when}.` : `Precipitación prevista desde el ${when}.`];
  }

  if (alert.type === 'heavy-rain') {
    const intensity = decimal.format(format.rain(alert.value));
    return ['Precipitación por encima del umbral', `Intensidad de ${intensity} ${format.rainUnit} prevista el ${when}.`];
  }

  const temperature = `${decimal.format(format.temperature(alert.value))} ${format.temperatureUnit}`;
  if (alert.type === 'low') return ['Temperatura baja', `Mínima prevista de ${temperature} el ${when}.`];
  if (alert.type === 'heat') return ['Temperatura alta', `Máxima prevista de ${temperature} el ${when}.`];
  return ['Riesgo de heladas', `Temperatura prevista de ${temperature} el ${when}.`];
}

function forecastAlertList(alerts, format) {
  const list = document.createElement('ul');
  list.className = 'meteo-alert-list';
  for (const alert of alerts) {
    const [title, description] = alertCopy(alert, format);
    const item = document.createElement('li');
    const heading = document.createElement('strong');
    const details = document.createElement('p');
    heading.textContent = title;
    details.textContent = description;
    item.append(heading, details);
    list.append(item);
  }
  return list;
}

function sourceLinks(location) {
  const country = meteoalarmCountry(location);
  const label = `${location?.region || ''} ${location?.name || ''}`;
  const isGipuzkoa = /gipuzkoa|guipúzcoa|arrasate|mondragón/i.test(label);
  const isInland = /arrasate|mondragón/i.test(label);
  const isBasque = isGipuzkoa || /euskadi|basque|país vasco|bizkaia|vizcaya|álava|araba/i.test(label);
  const links = [[METEOALARM, 'Ver avisos europeos en Meteoalarm']];
  if (country === 'ES' || isBasque) {
    const aemetUrl = isInland ? `${AEMET}?w=hoy&l=752002`
      : isGipuzkoa ? `${AEMET}?w=hoy&p=7520` : AEMET;
    links.unshift([aemetUrl, 'Consultar AEMET']);
  }
  if (isBasque) links.splice(1, 0, [EUSKALMET, 'Consultar Euskalmet']);
  return links;
}

function linkTo(href, title) {
  const link = document.createElement('a');
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = title;
  return link;
}

function formMarkup(format) {
  return `
    <div class="meteo-alert-option">
      <label><input type="checkbox" name="rainSoon"> Lluvia próxima</label>
      <label>Antelación (min) <input type="number" name="rainMinutes" min="5" max="1440" step="1" required></label>
    </div>
    <div class="meteo-alert-option">
      <label><input type="checkbox" name="heavyRain"> Precipitación intensa</label>
      <label>Intensidad (${format.rainUnit}) <input type="number" name="rainIntensity" min="0.00001" step="any" required></label>
    </div>
    <div class="meteo-alert-option">
      <label><input type="checkbox" name="lowTemperature"> Temperatura baja</label>
      <label>Umbral (${format.temperatureUnit}) <input type="number" name="lowThreshold" step="any" required></label>
    </div>
    <div class="meteo-alert-option">
      <label><input type="checkbox" name="highTemperature"> Temperatura alta</label>
      <label>Umbral (${format.temperatureUnit}) <input type="number" name="highThreshold" step="any" required></label>
    </div>
    <div class="meteo-alert-option">
      <label><input type="checkbox" name="frost"> Riesgo de heladas</label>
      <label>Umbral (${format.temperatureUnit}) <input type="number" name="frostThreshold" step="any" required></label>
    </div>
    <div class="meteo-alert-actions">
      <button type="submit" class="meteo-control">Guardar alertas</button>
      <span role="status" data-alert-saved></span>
    </div>
  `;
}

function configureForm(form, config, format, onSave) {
  const checkboxes = ['rainSoon', 'heavyRain', 'lowTemperature', 'highTemperature', 'frost'];
  const temperatures = ['lowThreshold', 'highThreshold', 'frostThreshold'];
  const field = (name) => form.elements.namedItem(name);
  for (const name of checkboxes) field(name).checked = config[name];
  for (const name of temperatures) {
    const value = format.temperature(config[name]);
    field(name).value = String(Math.round(value * 100) / 100);
  }
  field('rainMinutes').value = String(config.rainMinutes);
  field('rainIntensity').value = String(Math.round(format.rain(config.rainIntensity) * 100000) / 100000);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const next = Object.fromEntries(checkboxes.map(name => [name, field(name).checked]));
    for (const name of temperatures) next[name] = format.toCelsius(field(name).valueAsNumber);
    next.rainMinutes = field('rainMinutes').valueAsNumber;
    next.rainIntensity = format.toMillimetres(field('rainIntensity').valueAsNumber);
    onSave(next);
    form.querySelector('[data-alert-saved]').textContent = 'Alertas guardadas en este dispositivo.';
  });
}

export function renderAlerts(container, {
  weather, location, timeZone, settings = {}, rainThreshold = 0.1, formatting = {}, onChange = () => {},
} = {}) {
  const format = formatters(formatting, timeZone || weather?.timezone || location?.timezone || 'Europe/Madrid');
  const config = { ...DEFAULT_ALERTS, ...settings };
  const view = document.createElement('div');
  view.className = 'meteo-alerts';
  view.innerHTML = `
    <section class="meteo-pane">
      <div class="meteo-pane-heading"><div><h2>Avisos oficiales</h2><p>Información emitida por los organismos meteorológicos.</p></div></div>
      <div class="meteo-official-state" data-official-result role="status"></div>
      <div class="meteo-source-links"></div>
    </section>
    <section class="meteo-pane">
      <div class="meteo-pane-heading"><div><h2>Alertas locales</h2><p>Evaluación de tus umbrales sobre la previsión de Open-Meteo para las próximas 24 horas.</p></div></div>
      <div data-local-result></div>
    </section>
    <section class="meteo-pane">
      <div class="meteo-pane-heading"><div><h2>Configurar alertas locales</h2><p>Consulta estas alertas con la aplicación abierta.</p></div></div>
      <form class="meteo-alert-settings">${formMarkup(format)}</form>
    </section>
  `;
  container.replaceChildren(view);
  const localResult = view.querySelector('[data-local-result]');
  const officialResult = view.querySelector('[data-official-result]');
  const officialLinks = view.querySelector('.meteo-source-links');
  officialLinks.append(...sourceLinks(location).map(([url, name]) => linkTo(url, name)));

  function displayLocal(activeSettings) {
    const alerts = getLocalAlerts(weather, activeSettings, Date.now(), { rainThreshold });
    if (alerts.length) {
      localResult.replaceChildren(forecastAlertList(alerts, format));
    } else {
      const message = document.createElement('p');
      message.className = 'meteo-pane-message';
      message.textContent = weather
        ? 'Ninguna de las reglas activas se cumple en la previsión disponible.'
        : 'Las alertas locales aparecerán cuando haya una previsión disponible.';
      localResult.replaceChildren(message);
    }
  }
  displayLocal(config);
  configureForm(view.querySelector('form'), config, format, next => {
    displayLocal(next);
    onChange(next);
  });

  displayOfficial(officialResult, location, format);
}

const METEOALARM_COUNTRIES = 'AD AL AT BA BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IL IS IT LT LU LV MD ME MK MT NL NO PL PT RO RS SE SI SK'.split(' ');
const COUNTRY_NAMES = ['es', 'en'].map(language => new Intl.DisplayNames(language, { type: 'region' }));

function meteoalarmCountry(location) {
  const country = location?.country?.trim().toLowerCase();
  const supplied = location?.countryCode?.toUpperCase();
  const alpha2 = supplied || METEOALARM_COUNTRIES.find(code =>
    COUNTRY_NAMES.some(names => names.of(code).toLowerCase() === country));
  if (alpha2 === 'GB') return 'UK';
  return METEOALARM_COUNTRIES.includes(alpha2) ? alpha2 : null;
}

function warningQueryUrl(country, now, page) {
  const date = timestamp => new Date(timestamp).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const url = new URL(`${METEOGATE}/${country}`);
  url.searchParams.set('datetime', `${date(now - 24 * HOUR)}/${date(now)}`);
  url.searchParams.set('active', date(now));
  if (country === 'ES') url.searchParams.set('language', 'es-ES');
  if (page > 1) url.searchParams.set('page', String(page));
  return url;
}

async function warningPage(country, now, page) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(warningQueryUrl(country, now, page), { signal: controller.signal });
    if (!response.ok) throw new Error(`MeteoGate ${response.status}`);
    const value = await response.json();
    if (value.type !== 'FeatureCollection' || !Array.isArray(value.features)) throw new Error('Invalid collection');
    return value;
  } finally {
    clearTimeout(timer);
  }
}

function officialFeed(country, now) {
  const existing = officialRequests.get(country);
  if (existing && now - existing.at < OFFICIAL_CACHE_AGE) return existing.result;

  const result = (async () => {
    const first = await warningPage(country, now, 1);
    const total = first.metadata?.total_pages || 1;
    const pages = [first];
    for (let page = 2; page <= Math.min(total, 4); page++) {
      pages.push(await warningPage(country, now, page));
    }
    return {
      features: pages.flatMap(({ features }) => features),
      complete: pages.length >= total,
    };
  })();
  if (officialRequests.size >= 8) officialRequests.delete(officialRequests.keys().next().value);
  officialRequests.set(country, { at: now, result });
  result.catch(() => {
    if (officialRequests.get(country)?.result === result) officialRequests.delete(country);
  });
  return result;
}

function nearLocation(feature, location) {
  const ring = feature.geometry?.coordinates?.[0];
  if (feature.geometry?.type !== 'Polygon' || !Array.isArray(ring)) return false;
  const points = ring.filter((point) => point.length >= 2 && point.slice(0, 2).every(Number.isFinite));
  if (!points.length) return false;
  const longitude = points.map(point => point[0]);
  const latitude = points.map(point => point[1]);
  return location.longitude >= Math.min(...longitude) && location.longitude <= Math.max(...longitude)
    && location.latitude >= Math.min(...latitude) && location.latitude <= Math.max(...latitude);
}


async function displayEuropeanIndex(result, location, format) {
  const country = meteoalarmCountry(location);
  if (!country) {
    result.textContent = 'La consulta de avisos no está disponible en este momento. Consulta el organismo meteorológico de tu ubicación.';
    return;
  }
  result.textContent = 'Consultando el índice de avisos de Meteoalarm…';
  try {
    const { features, complete } = await officialFeed(country, Date.now());
    if (!result.isConnected) return;
    const notices = new Map();
    for (const feature of features) {
      const properties = feature.properties;
      if (!properties?.alertId || properties.supersededAt || !nearLocation(feature, location)) continue;
      const link = safeOfficialLink(feature.links?.find(({ rel }) => rel === 'canonical')?.href);
      const time = Date.parse(properties.hubTime);
      if (link && Number.isFinite(time)) notices.set(properties.alertId, { link, time });
    }

    const summary = document.createElement('p');
    summary.textContent = notices.size
      ? 'El índice devuelve avisos cuya zona aproximada coincide con tus coordenadas. Abre cada aviso para confirmar el fenómeno y la zona oficial.'
      : 'Sin coincidencias en el índice consultado. El portal del organismo ofrece la cobertura oficial completa.';
    result.replaceChildren(summary);

    if (notices.size) {
      const list = document.createElement('ul');
      list.className = 'meteo-official-list';
      for (const { link, time } of [...notices.values()].sort((a, b) => b.time - a.time)) {
        const item = document.createElement('li');
        item.append(linkTo(link, `Aviso incorporado el ${format.time(time)}`));
        list.append(item);
      }
      result.append(list);
    }
    const source = document.createElement('p');
    source.className = 'meteo-official-source';
    source.append(complete ? 'Índice activo con emisiones de las últimas 24 h. ' : 'Resultados parciales del índice activo. ');
    source.append(linkTo('https://api.meteogate.eu/warnings/docs', 'Meteoalarm vía MeteoGate'));
    source.append(' · ');
    source.append(linkTo('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'));
    result.append(source);
  } catch {
    if (result.isConnected) result.textContent = 'El índice oficial no está disponible en este momento. Consulta los organismos directamente.';
  }
}

function safeOfficialLink(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function relayFeed(location, now) {
  const latitude = location.latitude.toFixed(5);
  const longitude = location.longitude.toFixed(5);
  const key = `${latitude},${longitude}`;
  const existing = relayRequests.get(key);
  if (existing && now - existing.at < OFFICIAL_CACHE_AGE) return existing.result;

  const url = new URL(LIBREWXR);
  url.search = new URLSearchParams({ lat: latitude, lon: longitude, simplify: '10000' });
  const result = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`LibreWXR ${response.status}`);
      const data = await response.json();
      if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Invalid collection');
      return data.features;
    } finally {
      clearTimeout(timer);
    }
  })();
  if (relayRequests.size >= 8) relayRequests.delete(relayRequests.keys().next().value);
  relayRequests.set(key, { at: now, result });
  result.catch(() => {
    if (relayRequests.get(key)?.result === result) relayRequests.delete(key);
  });
  return result;
}

const severityLabels = {
  Extreme: 'Extremo',
  Severe: 'Grave',
  Moderate: 'Moderado',
  Minor: 'Leve',
};

async function displayOfficial(result, location, format) {
  if (!Number.isFinite(location?.latitude) || !Number.isFinite(location?.longitude)) {
    result.textContent = 'Selecciona la ubicación para consultar sus avisos.';
    return;
  }
  result.textContent = 'Consultando avisos oficiales…';

  try {
    const features = await relayFeed(location, Date.now());
    if (!result.isConnected) return;
    const entries = new Map();
    const now = Date.now();
    for (const { properties } of features) {
      if (typeof properties?.title !== 'string' || (properties.expires && properties.expires * 1000 <= now)) continue;
      const regions = Array.isArray(properties.regions) ? properties.regions.filter(value => typeof value === 'string').join(', ') : '';
      const key = `${properties.title} · ${regions} · ${properties.expires || ''}`;
      const previous = entries.get(key);
      if (previous && previous.time >= properties.time) continue;
      entries.set(key, { ...properties, regions });
    }

    result.replaceChildren();
    if (entries.size) {
      const list = document.createElement('ul');
      list.className = 'meteo-alert-list meteo-official-list';
      for (const notice of [...entries.values()].sort((a, b) => b.time - a.time)) {
        const item = document.createElement('li');
        const title = document.createElement('strong');
        title.textContent = notice.title;
        item.append(title);

        const metadata = [
          severityLabels[notice.severity],
          notice.regions,
          Number.isFinite(notice.expires) && notice.expires ? `Vence el ${format.time(notice.expires * 1000)}` : null,
        ].filter(Boolean);
        if (metadata.length) {
          const label = document.createElement('p');
          label.textContent = metadata.join(' · ');
          item.append(label);
        }
        if (typeof notice.description === 'string' && notice.description.trim()) {
          const description = document.createElement('p');
          description.textContent = notice.description;
          item.append(description);
        }
        const href = safeOfficialLink(notice.uri);
        if (href) item.append(linkTo(href, 'Abrir aviso del organismo emisor'));
        list.append(item);
      }
      result.append(list);
    } else {
      const summary = document.createElement('p');
      summary.textContent = 'La fuente consultada no devuelve avisos para estas coordenadas.';
      result.append(summary);
    }

    const source = document.createElement('p');
    source.className = 'meteo-official-source';
    source.append('Avisos CAP de los organismos emisores, consultados mediante ');
    source.append(linkTo('https://github.com/JoshuaKimsey/LibreWXR/blob/main/docs/alerts.md', 'LibreWXR'));
    source.append(' · ');
    source.append(linkTo('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0'));
    result.append(source);
  } catch {
    if (result.isConnected) displayEuropeanIndex(result, location, format);
  }
}
