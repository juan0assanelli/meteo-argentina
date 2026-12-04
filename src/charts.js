import { icon, weatherIcon, weatherLabel } from './icons.js';
import { analyzeRain, analyzeTemperature, rainIntensityLevel } from './weather.js';

const rainRanges = [2, 6, 12, 24];
const temperatureRanges = [12, 24, 48];
const minute = 60_000;
const hour = 60 * minute;
const borderLeft = 44;
const borderRight = 20;
const plotTop = 23;
const plotBottom = 148;
const plotHeight = plotBottom - plotTop;
const graphHeight = 178;
const numberFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
let chartSequence = 0;

function number(value, suffix = '') {
  return Number.isFinite(value) ? `${numberFormat.format(value)}${suffix}` : '—';
}

function getFormatters(weather, options) {
  const timeZone = weather.timezone || options.timeZone || 'Europe/Madrid';
  const clock = new Intl.DateTimeFormat('es-ES', {
    timeZone, hour: '2-digit', minute: '2-digit',
    hourCycle: options.hourCycle === 'h12' ? 'h12' : 'h23',
  });
  const offsetClock = new Intl.DateTimeFormat('es-ES', { timeZone, timeZoneName: 'shortOffset' });
  const day = new Intl.DateTimeFormat('es-ES', { timeZone, day: 'numeric', month: 'short' });
  const shortDay = new Intl.DateTimeFormat('es-ES', { timeZone, day: '2-digit', month: '2-digit' });
  const weekday = new Intl.DateTimeFormat('es-ES', { timeZone, weekday: 'short' });
  const localDate = new Intl.DateTimeFormat('es-ES', { timeZone, dateStyle: 'short' });
  const fahrenheit = options.temperatureUnit === 'fahrenheit' || options.temperatureUnit === '°F';
  const inches = options.precipitationUnit === 'in';
  const temp = value => Number.isFinite(value) ? (fahrenheit ? value * 9 / 5 + 32 : value) : null;
  const precip = value => Number.isFinite(value) ? value / (inches ? 25.4 : 1) : null;
  const tempUnit = fahrenheit ? '°F' : '°C';
  const precipUnit = inches ? 'pulg' : 'mm';
  const windUnit = ['mph', 'm/s', 'kn'].includes(options.windUnit) ? options.windUnit : 'km/h';
  const windFactor = { mph: 0.621371, 'm/s': 1 / 3.6, kn: 0.539957, 'km/h': 1 }[windUnit];
  function fullClock(time) {
    if (!Number.isFinite(time)) return '—';
    const label = clock.format(time);
    const repeated = [hour, -hour, hour / 2, -hour / 2].some(change => clock.format(time + change) === label);
    const offset = repeated && offsetClock.formatToParts(time).find(part => part.type === 'timeZoneName')?.value;
    return offset ? `${label} (${offset})` : label;
  }

  return {
    clock: time => Number.isFinite(time) ? clock.format(time) : '—',
    fullClock,
    date: time => Number.isFinite(time) ? day.format(time) : '—',
    shortDate: time => Number.isFinite(time) ? shortDay.format(time) : '—',
    day: time => Number.isFinite(time) ? localDate.format(time) : '—',
    weekday: time => Number.isFinite(time) ? weekday.format(time).replace(/\.$/, '') : '—',
    at: (time, now) => {
      if (!Number.isFinite(time)) return '—';
      const label = fullClock(time);
      return day.format(time) === day.format(now) ? label : `${label} del ${day.format(time)}`;
    },
    temp, precip, tempUnit, precipUnit,
    temperature: (value, short = false) => {
      const degrees = temp(value);
      return number(short && degrees !== null ? Math.round(degrees) : degrees, short ? '°' : ` ${tempUnit}`);
    },
    amount: value => number(precip(value), ` ${precipUnit}`),
    intensity: value => number(precip(value), ` ${precipUnit}/h`),
    wind: value => number(Number.isFinite(value) ? value * windFactor : null, ` ${windUnit}`),
    probability: value => number(value, ' %'),
  };
}

function duration(minutes) {
  const rounded = Math.max(0, Math.round(minutes));
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ');
}

function panelHeading({ id, title, subtitle, glyph, ranges, activeRange }) {
  return `<div class="weather-chart-heading">
    <div class="weather-chart-title">
      <span class="weather-chart-icon" aria-hidden="true">${icon(glyph, 23)}</span>
      <div><h2 id="${id}">${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>
    </div>
    ${ranges ? `<div class="weather-range" role="group" aria-label="Horizonte de previsión">
      ${ranges.map(range => `<button type="button" data-range="${range}" aria-label="${range} horas" aria-pressed="${range === activeRange}">${range} h</button>`).join('')}
    </div>` : ''}
  </div>`;
}

function connectRanges(panel, currentRange, draw, onRangeChange) {
  panel.querySelector('.weather-range')?.addEventListener('click', event => {
    const button = event.target.closest('button[data-range]');
    if (!button) return;
    const range = Number(button.dataset.range);
    if (range === currentRange) return;
    draw(range);
    panel.querySelector(`button[data-range="${range}"]`)?.focus({ preventScroll: true });
    onRangeChange?.(range);
  });
}

function chartPlaceholder(message) {
  return `<p class="weather-chart-empty">${message}</p>`;
}

function niceStep(span, count = 4) {
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].find(scale => scale >= raw / magnitude) || 10) * magnitude;
}

function chartScale(values, { zero = false, minSpan = 2 } = {}) {
  const minValue = values.length ? Math.min(...values) : 0;
  const maxValue = values.length ? Math.max(...values) : 0;
  const rawMin = zero ? 0 : minValue - Math.max((maxValue - minValue) * 0.12, minSpan / 5);
  const rawMax = Math.max(rawMin + minSpan, maxValue + (zero ? 0 : minSpan / 3));
  const step = niceStep(rawMax - rawMin);
  const low = Math.floor(rawMin / step) * step;
  const high = Math.ceil(rawMax / step) * step;
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, index) => low + step * index);
  const y = value => plotBottom - (value - low) * plotHeight / (high - low);
  return { ticks, y };
}

function graphGeometry(container, count, pointSpacing) {
  const width = Math.max(container.clientWidth, borderLeft + borderRight + count * pointSpacing);
  const plotRight = width - borderRight;
  const spacing = (plotRight - borderLeft) / count;
  const x = index => borderLeft + (index + 0.5) * spacing;
  const remainingLabelWidth = 62;
  const every = Math.max(1, Math.ceil(remainingLabelWidth / spacing));
  return { width, plotRight, spacing, x, every };
}

function graphAxes(geometry, scale, points, timeAt, formatter) {
  const { plotRight, every, x } = geometry;
  const grid = scale.ticks.map(value => `<g class="weather-graph-grid">
    <line x1="${borderLeft}" x2="${plotRight}" y1="${scale.y(value)}" y2="${scale.y(value)}"/>
    <text x="${borderLeft - 7}" y="${scale.y(value) + 4}" text-anchor="end">${number(value)}</text>
  </g>`).join('');
  const labels = points.map((point, index) => index % every === 0
    ? `<text class="weather-graph-time" x="${x(index)}" y="${plotBottom + 20}" text-anchor="middle">${formatter.clock(timeAt(point))}</text>` : '').join('');
  return `${grid}<path class="weather-graph-axis" d="M ${borderLeft} ${plotTop} V ${plotBottom} H ${plotRight}"/>${labels}`;
}

function markerPosition(firstX, lastX, firstTime, lastTime, now) {
  const fraction = Math.min(1, Math.max(0, lastTime > firstTime ? (now - firstTime) / (lastTime - firstTime) : 0));
  return firstX + (lastX - firstX) * fraction;
}

function currentMarker(geometry, now, firstTime, lastTime) {
  if (!Number.isFinite(firstTime) || !Number.isFinite(lastTime)) return '';
  const { plotRight: lastX } = geometry;
  const firstX = borderLeft;
  const position = markerPosition(firstX, lastX, firstTime, lastTime, now);
  return `<g data-chart-now="${firstX} ${lastX} ${firstTime} ${lastTime}">
    <line class="weather-graph-now" x1="${position}" x2="${position}" y1="${plotTop}" y2="${plotBottom}"/>
    <text class="weather-graph-now-label" x="${position + 4}" y="${plotTop - 8}">Ahora</text></g>`;
}

export function updateChartTime(now = Date.now(), root = document) {
  for (const marker of root.querySelectorAll('[data-chart-now]')) {
    const [firstX, lastX, firstTime, lastTime] = marker.dataset.chartNow.split(' ').map(Number);
    const position = markerPosition(firstX, lastX, firstTime, lastTime, now);
    const [line, label] = marker.children;
    line.setAttribute('x1', position);
    line.setAttribute('x2', position);
    label.setAttribute('x', position + 4);
  }
}

function graphButtons(points, geometry, labelFor, selected) {
  return points.map((point, index) => `<button type="button" class="weather-graph-target" data-index="${index}"
    style="left:${geometry.x(index) - geometry.spacing / 2}px;width:${geometry.spacing}px"
    aria-label="${labelFor(point)}" aria-pressed="${selected === index}" tabindex="${selected === index ? 0 : -1}"></button>`).join('');
}

function renderResponsiveGraph(container, render) {
  let width = container.clientWidth;
  render(0);
  if (typeof ResizeObserver !== 'function') return;

  const observer = new ResizeObserver(() => {
    if (!container.isConnected) {
      observer.disconnect();
      return;
    }
    const nextWidth = container.clientWidth;
    if (nextWidth === width) return;
    width = nextWidth;
    const selected = container.querySelector('button[aria-pressed="true"]');
    const active = Number(selected?.dataset.index ?? 0);
    const focused = selected === document.activeElement;
    render(active);
    if (focused) container.querySelector(`button[data-index="${active}"]`)?.focus({ preventScroll: true });
  });
  observer.observe(container);
}

function drawInteractiveGraph(container, { status, active, geometry, points, axes, art, background = '', labelFor, detailFor, accessibleLabel, height = graphHeight }) {
  container.innerHTML = `<div class="weather-graph" role="group" aria-label="${accessibleLabel}" style="width:${geometry.width}px;height:${height}px">
      <svg width="${geometry.width}" height="${height}" viewBox="0 0 ${geometry.width} ${height}" aria-hidden="true">${background}${axes}${art}</svg>
      ${graphButtons(points, geometry, labelFor, active)}
    </div>`;
  const graph = container.firstElementChild;
  const controls = [...graph.querySelectorAll('button')];
  const shapes = [...graph.querySelectorAll('[data-shape]')];
  let selected = active;
  function select(index, focus = false) {
    controls[selected].setAttribute('aria-pressed', 'false');
    controls[selected].tabIndex = -1;
    shapes[selected]?.classList.remove('is-selected');
    selected = index;
    controls[index].setAttribute('aria-pressed', 'true');
    controls[index].tabIndex = 0;
    shapes[index]?.classList.add('is-selected');
    const detail = detailFor(points[index]);
    if (status.innerHTML !== detail) status.innerHTML = detail;
    if (focus) controls[index].focus({ preventScroll: true });
    const left = controls[index].offsetLeft;
    const right = left + controls[index].offsetWidth;
    if (left < container.scrollLeft) container.scrollLeft = left;
    if (right > container.scrollLeft + container.clientWidth) container.scrollLeft = right - container.clientWidth;
  }
  graph.addEventListener('click', event => {
    const button = event.target.closest('button[data-index]');
    if (button) select(Number(button.dataset.index));
  });
  graph.addEventListener('keydown', event => {
    const button = event.target.closest('button[data-index]');
    if (!button) return;
    const index = Number(button.dataset.index);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: points.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(Math.min(points.length - 1, Math.max(0, next)), true);
  });
  select(selected);
}

function fact(label, value) {
  return `<div><dt>${label}</dt><dd>${value}</dd></div>`;
}

function rainSummary(result, formatter, range) {
  const episode = result.nextEpisode;
  if (!result.intervals.some(point => Number.isFinite(point.amount))) {
    return 'No hay datos de precipitación disponibles para este período.';
  }
  if (!episode) {
    if (!result.complete) return 'Los datos disponibles no indican episodios por encima del umbral en el período consultado.';
    return result.intervals.every(point => point.amount === 0)
      ? `No se esperan precipitaciones durante las próximas ${range} h.`
      : `Se prevén cantidades por debajo del umbral de episodio durante las próximas ${range} h.`;
  }
  const start = episode.ongoing
    ? 'El modelo indica lluvia en curso'
    : episode.startBounded ? `Se espera que empiece a llover a las ${formatter.at(episode.start, result.now)}` : 'El inicio estimado de la lluvia queda fuera de los datos disponibles';
  const end = episode.endBounded
    ? `, con final estimado a las ${formatter.at(episode.end, result.now)}.`
    : '. El final del episodio queda fuera de los datos disponibles.';
  const peakStart = formatter.at(episode.peakStart, result.now);
  const peakEnd = formatter.at(episode.peakTime, result.now);
  const peak = episode.peakStart >= result.now ? 'La mayor intensidad se espera' : 'El modelo sitúa el pico';
  return `${start}${end} ${peak} entre las ${peakStart} y las ${peakEnd}.`;
}

function rainEpisodeFacts(result, formatter) {
  const episode = result.nextEpisode;
  if (!episode) return [fact('Acumulado disponible', formatter.amount(result.accumulated)), fact('Probabilidad máxima', formatter.probability(result.probability))].join('');
  return [
    fact('Acumulado del episodio', `${episode.startBounded && episode.endBounded ? '' : '≥ '}${formatter.amount(episode.accumulated)}`),
    fact('Duración estimada', `${episode.startBounded && episode.endBounded ? '' : '≥ '}${duration(episode.durationMinutes)}`),
    fact('Intensidad máxima', formatter.intensity(episode.peakIntensity)),
    fact('Probabilidad máxima', formatter.probability(episode.probability)),
  ].join('');
}

export function renderRain(panel, weather, options = {}) {
  const id = `rain-${++chartSequence}`;
  const formatter = getFormatters(weather, { ...options, precipitationUnit: 'mm' });
  function draw(range) {
    const now = options.now ?? Date.now();
    const result = analyzeRain(weather, { now, hours: range, threshold: options.rainThreshold ?? 0.1 });
    const resolution = weather.rainResolution;
    const sourceMinutes = Number.isFinite(resolution?.minutes) ? resolution.minutes : null;
    const method = sourceMinutes === 15
      ? resolution.interpolated === false ? 'Datos de Open-Meteo cada 15 min.' : 'La serie de 15 min puede incluir datos horarios interpolados por Open-Meteo.'
      : sourceMinutes ? `Sin datos de 15 min. Intervalos de ${sourceMinutes} min del modelo de Open-Meteo.` : 'Resolución del modelo sin confirmar.';
    const others = result.episodes.filter(episode => episode !== result.nextEpisode);
    const coverage = result.complete ? '' : ' Cobertura parcial de datos en este horizonte.';
    panel.innerHTML = `<article class="weather-chart-card" aria-labelledby="${id}">
      ${panelHeading({ id, title: 'Lluvia en detalle', subtitle: 'Precipitación prevista por intervalo', glyph: 'cloud-rain', ranges: rainRanges, activeRange: range })}
      <p class="weather-chart-summary">${rainSummary(result, formatter, range)}</p>
      <div class="weather-rain-body">
        <div class="weather-chart-content">
          <div class="weather-chart-unit">Precipitación (mm${sourceMinutes ? ` en ${sourceMinutes} min` : ' por intervalo'})</div>
          <div class="weather-graph-scroll"></div>
          <p class="weather-graph-selection" id="${id}-value" aria-live="polite"></p>
        </div>
        <dl class="weather-rain-facts">${rainEpisodeFacts(result, formatter)}</dl>
      </div>
      ${others.length ? `<details class="weather-chart-expand"><summary>Episodios posteriores (${others.length})</summary>
        <ul>${others.map(episode => `<li>${formatter.at(episode.start, now)} ${episode.endBounded ? `a ${formatter.at(episode.end, now)}` : 'en adelante'} · ${formatter.amount(episode.accumulated)} · pico de ${formatter.intensity(episode.peakIntensity)}</li>`).join('')}</ul></details>` : ''}
      <p class="weather-chart-note">${method} El color indica intensidad equivalente en mm/h. La probabilidad corresponde a la previsión horaria.${coverage}</p>
    </article>`;
    connectRanges(panel, range, draw, options.onRangeChange);
    const scroll = panel.querySelector('.weather-graph-scroll');
    const points = result.intervals;
    if (!points.some(point => Number.isFinite(point.amount))) {
      scroll.innerHTML = chartPlaceholder('Precipitación sin datos en este período.');
      return;
    }
    const values = points.map(point => point.amount).filter(Number.isFinite);
    const scale = chartScale(values, { zero: true, minSpan: 0.25 });
    const first = points[0];
    const last = points.at(-1);
    const title = point => `${formatter.at(point.start, now)} a ${formatter.at(point.end, now)}`;
    const status = panel.querySelector('.weather-graph-selection');
    renderResponsiveGraph(scroll, active => {
      const geometry = graphGeometry(scroll, points.length, options.compact ? 19 : 23);
      const barWidth = Math.min(52, Math.max(3, geometry.spacing - Math.min(6, geometry.spacing * 0.28)));
      const bars = points.map((point, index) => {
        const valid = Number.isFinite(point.amount);
        const height = valid ? Math.max(0, plotBottom - scale.y(point.amount)) : 5;
        const level = valid ? rainIntensityLevel(point.intensity).id : 'missing';
        return `<rect data-shape="${index}" class="weather-rain-bar rain-${level}" x="${geometry.x(index) - barWidth / 2}" y="${plotBottom - height}" width="${barWidth}" height="${height}" rx="${Math.min(4, barWidth / 3)}"/>`;
      }).join('');
      drawInteractiveGraph(scroll, {
        status, active, geometry, points,
        axes: graphAxes(geometry, scale, points, point => point.start, formatter),
        art: `${bars}${currentMarker(geometry, now, first.start, last.end)}`,
        labelFor: point => `${title(point)}, ${formatter.amount(point.amount)} en el intervalo, intensidad equivalente ${formatter.intensity(point.intensity)}, probabilidad ${formatter.probability(point.probability)}`,
        detailFor: point => `<strong>${title(point)}</strong><span>${formatter.amount(point.amount)} en el intervalo</span><span>${formatter.intensity(point.intensity)}${point.intensity > 0 ? ` · ${rainIntensityLevel(point.intensity).label}` : ''}</span><span>${formatter.probability(point.probability)} de probabilidad</span>`,
        accessibleLabel: 'Barras de precipitación por intervalo. Usa las flechas para recorrerlas.',
      });
    });
  }
  draw(rainRanges.includes(options.range) ? options.range : 6);
}

function temperatureSummary(result, formatter, now) {
  const messages = [];
  if (result.max) messages.push(`Máxima prevista de ${formatter.temperature(result.max.temperature)} a las ${formatter.at(result.max.time, now)}.`);
  if (result.min) messages.push(`Mínima prevista de ${formatter.temperature(result.min.temperature)} a las ${formatter.at(result.min.time, now)}.`);
  return messages.join(' ') || 'No hay previsión térmica disponible para este período.';
}

function temperaturePaths(points, geometry, scale, valueAt) {
  const runs = [];
  let lastTime;
  let current = [];
  points.forEach((point, index) => {
    const value = valueAt(point);
    if (!Number.isFinite(value) || (lastTime != null && point.time - lastTime > hour)) {
      if (current.length) runs.push(current);
      current = [];
    }
    if (Number.isFinite(value)) current.push({ x: geometry.x(index), y: scale.y(value) });
    lastTime = point.time;
  });
  if (current.length) runs.push(current);
  return runs.map(run => ({
    start: run[0].x,
    line: run.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' '),
  }));
}

function temperatureDaylight(points, geometry) {
  return points.map((point, index) => {
    if (typeof point.isDay !== 'boolean') return '';
    const phase = point.isDay ? 'day' : 'night';
    return `<rect class="weather-temp-${phase}" x="${geometry.x(index) - geometry.spacing / 2}" y="${plotTop}" width="${geometry.spacing}" height="${plotHeight}"/>`;
  }).join('');
}

function temperatureIcons(points, geometry) {
  const every = Math.max(2, geometry.every);
  return points.map((point, index) => index % every === 0 && Number.isFinite(point.weatherCode)
    ? `<g class="weather-hour-icon" transform="translate(${geometry.x(index) - 13}, ${plotBottom + 25})">${weatherIcon(point.weatherCode, { night: point.isDay === false, size: 26 })}</g>`
    : '').join('');
}

export function renderTemperature(panel, weather, options = {}) {
  const id = `temperature-${++chartSequence}`;
  const formatter = getFormatters(weather, options);
  function draw(range) {
    const now = options.now ?? Date.now();
    const result = analyzeTemperature(weather, { now, hours: range });
    const points = result.points;
    panel.innerHTML = `<article class="weather-chart-card" aria-labelledby="${id}">
      ${panelHeading({ id, title: 'Temperatura por horas', subtitle: 'Evolución y sensación térmica', glyph: 'thermometer', ranges: temperatureRanges, activeRange: range })}
      <p class="weather-chart-summary">${temperatureSummary(result, formatter, now)}</p>
      <div class="weather-temp-legend"><span class="weather-chart-unit">${formatter.tempUnit}</span>
        <span><i class="weather-key-temperature" aria-hidden="true"></i>Temperatura</span>
        <span><i class="weather-key-feels" aria-hidden="true"></i>Sensación térmica</span>
        ${points.some(point => typeof point.isDay === 'boolean') ? '<span><i class="weather-key-day" aria-hidden="true"></i>Día</span><span><i class="weather-key-night" aria-hidden="true"></i>Noche</span>' : ''}
      </div>
      <div class="weather-graph-scroll"></div>
      <p class="weather-graph-selection" id="${id}-value" aria-live="polite"></p>
      ${points.length && !options.compact ? `<details class="weather-chart-expand weather-hours-expand">
        <summary>Previsión completa por horas (${range} h)</summary><div data-hour-table></div></details>` : ''}
    </article>`;
    connectRanges(panel, range, draw, options.onRangeChange);
    const hourly = panel.querySelector('.weather-hours-expand');
    hourly?.addEventListener('toggle', () => {
      const table = hourly.querySelector('[data-hour-table]');
      if (hourly.open && !table.firstChild) table.innerHTML = hourlyTable(points, formatter, true);
    });
    const scroll = panel.querySelector('.weather-graph-scroll');
    const values = points.flatMap(point => [formatter.temp(point.temperature), formatter.temp(point.feelsLike)]).filter(Number.isFinite);
    if (!values.length) {
      scroll.innerHTML = chartPlaceholder('Temperatura sin datos en este período.');
      return;
    }
    const scale = chartScale(values, { minSpan: formatter.tempUnit === '°F' ? 4 : 2 });
    const status = panel.querySelector('.weather-graph-selection');
    renderResponsiveGraph(scroll, active => {
      const geometry = graphGeometry(scroll, points.length, options.compact ? 41 : 48);
      const tempPaths = temperaturePaths(points, geometry, scale, point => formatter.temp(point.temperature));
      const feelsPaths = temperaturePaths(points, geometry, scale, point => formatter.temp(point.feelsLike));
      const labels = points.map((point, index) => {
        const x = geometry.x(index);
        const temperature = formatter.temp(point.temperature);
        const feels = formatter.temp(point.feelsLike);
        const extreme = point === result.max ? ' is-max' : point === result.min ? ' is-min' : '';
        return `<g data-shape="${index}" class="weather-temp-point${extreme}">
          ${Number.isFinite(feels) ? `<circle class="weather-feels-dot" cx="${x}" cy="${scale.y(feels)}" r="3"/>` : ''}
          ${Number.isFinite(temperature) ? `<circle class="weather-temp-dot" cx="${x}" cy="${scale.y(temperature)}" r="4"/>
            <text x="${x}" y="${scale.y(temperature) - 9}" class="weather-temp-value" text-anchor="middle">${number(Math.round(temperature), '°')}</text>` : ''}</g>`;
      }).join('');
      const areas = tempPaths.map(path => `<path fill="url(#${id}-fill)" d="${path.line} V ${plotBottom} H ${path.start} Z"/>`).join('');
      const lines = [...tempPaths.map(path => `<path class="weather-temp-line" d="${path.line}"/>`),
        ...feelsPaths.map(path => `<path class="weather-feels-line" d="${path.line}"/>`)].join('');
      drawInteractiveGraph(scroll, {
        status, active, geometry, points, height: graphHeight + 23,
        background: temperatureDaylight(points, geometry),
        axes: graphAxes(geometry, scale, points, point => point.time, formatter),
        art: `<defs><linearGradient id="${id}-fill" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" class="weather-temp-fill-top"/><stop offset="1" class="weather-temp-fill-bottom"/></linearGradient></defs>${areas}${lines}${labels}${currentMarker(geometry, now, points[0].time - hour / 2, points.at(-1).time + hour / 2)}${temperatureIcons(points, geometry)}`,
        labelFor: point => `${formatter.at(point.time, now)}, ${formatter.temperature(point.temperature)}, sensación ${formatter.temperature(point.feelsLike)}, ${weatherLabel(point.weatherCode)}${typeof point.isDay === 'boolean' ? point.isDay ? ', día' : ', noche' : ''}`,
        detailFor: point => `<strong>${formatter.at(point.time, now)}</strong><span>${formatter.temperature(point.temperature)}${point === result.max ? ' · máxima' : point === result.min ? ' · mínima' : ''}</span><span>Sensación ${formatter.temperature(point.feelsLike)}</span><span>${weatherLabel(point.weatherCode)}</span>`,
        accessibleLabel: 'Curvas de temperatura y sensación térmica. Usa las flechas para recorrer las horas.',
      });
    });
  }
  draw(temperatureRanges.includes(options.range) ? options.range : 24);
}

function hourlyTable(points, formatter, includeDate = false) {
  return `<div class="weather-hour-grid" tabindex="0" role="region" aria-label="Previsión meteorológica por hora"><table class="weather-hour-table">
      <thead><tr>${includeDate ? '<th scope="col">Día</th>' : ''}<th scope="col">Hora</th><th scope="col">Cielo</th><th scope="col">Temperatura</th><th scope="col">Sensación</th><th scope="col">Precip.</th><th scope="col">Probabilidad</th><th scope="col">Viento</th></tr></thead>
      <tbody>${points.map(point => `<tr>${includeDate ? `<td>${formatter.date(point.time)}</td>` : ''}<th scope="row">${formatter.fullClock(point.time)}</th><td>${weatherLabel(point.weatherCode)}</td><td>${formatter.temperature(point.temperature)}</td><td>${formatter.temperature(point.feelsLike)}</td><td>${formatter.amount(point.precipitation)}</td><td>${formatter.probability(point.probability)}</td><td>${formatter.wind(point.windSpeed)}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

function selectedDayMarkup(day, weather, formatter) {
  const points = weather.hourly.filter(point => formatter.day(point.time) === formatter.day(day.time));
  return `<div class="weather-day-detail-heading"><h3>${formatter.weekday(day.time)} ${formatter.date(day.time)}</h3><span>${weatherLabel(day.weatherCode)}</span></div>
    <dl class="weather-day-facts">
      ${fact('Máxima / mínima', `${formatter.temperature(day.max)} / ${formatter.temperature(day.min)}`)}
      ${fact('Probabilidad de precipitación', formatter.probability(day.probability))}
      ${fact('Precipitación acumulada', formatter.amount(day.precipitation))}
      ${fact('Viento máximo', formatter.wind(day.windSpeed))}
    </dl>
    ${points.length ? hourlyTable(points, formatter) : chartPlaceholder('No hay previsión por horas para esta fecha.')}`;
}

function dailyTemperatureRange(day, forecastMin, forecastMax, formatter) {
  const valid = Number.isFinite(day.min) && Number.isFinite(day.max) && day.max >= day.min;
  const span = forecastMax - forecastMin || 1;
  const left = valid ? (day.min - forecastMin) * 100 / span : 0;
  const width = valid ? (day.max - day.min) * 100 / span : 0;
  return `<span class="weather-daily-extremes">
    <span class="weather-daily-low">${formatter.temperature(day.min, true)}</span>
    <span class="weather-daily-track${valid ? '' : ' is-missing'}"><span style="--range-left:${left}%;--range-width:${width}%"></span></span>
    <span class="weather-daily-high">${formatter.temperature(day.max, true)}</span>
  </span>`;
}

export function renderDaily(panel, weather, options = {}) {
  const id = `daily-${++chartSequence}`;
  const formatter = getFormatters(weather, options);
  const now = options.now ?? Date.now();
  const today = formatter.day(now);
  const days = weather.daily.filter(day => day.time > now && formatter.day(day.time) !== today).slice(0, 7);
  const bounds = days.flatMap(day => [day.min, day.max]).filter(Number.isFinite);
  const forecastMin = bounds.length ? Math.min(...bounds) : 0;
  const forecastMax = bounds.length ? Math.max(...bounds) : 0;
  panel.innerHTML = `<article class="weather-chart-card weather-daily-card" aria-labelledby="${id}">
    ${panelHeading({ id, title: 'Próximos 7 días', glyph: 'calendar-days' })}
    ${days.length ? `<div class="weather-daily-head" aria-hidden="true"><span>Día</span><span></span><span>Precip.</span><span>Mín. / máx.</span></div>
    <div class="weather-daily-grid">
      ${days.map((day, index) => `<button type="button" class="weather-daily-button" data-day="${index}" aria-expanded="false" aria-controls="${id}-detail"
        aria-label="${formatter.weekday(day.time)} ${formatter.date(day.time)}, ${weatherLabel(day.weatherCode)}, mínima ${formatter.temperature(day.min)}, máxima ${formatter.temperature(day.max)}, ${formatter.probability(day.probability)} de probabilidad de precipitación, ${formatter.amount(day.precipitation)} previstos">
        <span class="weather-daily-day"><strong>${formatter.weekday(day.time)}</strong><small>${formatter.shortDate(day.time)}</small></span>
        ${Number.isFinite(day.weatherCode) ? weatherIcon(day.weatherCode, { size: 28 }) : '<span aria-hidden="true">—</span>'}
        <span class="weather-daily-rain"><strong>${formatter.probability(day.probability)}</strong><small>${formatter.amount(day.precipitation)}</small></span>
        ${dailyTemperatureRange(day, forecastMin, forecastMax, formatter)}
      </button>`).join('')}
    </div><div class="weather-day-detail" id="${id}-detail" hidden></div>` : chartPlaceholder('Previsión diaria sin datos.')}
  </article>`;
  const grid = panel.querySelector('.weather-daily-grid');
  const details = panel.querySelector('.weather-day-detail');
  grid?.addEventListener('click', event => {
    const button = event.target.closest('.weather-daily-button');
    if (!button) return;
    const wasOpen = button.getAttribute('aria-expanded') === 'true';
    grid.querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
    details.hidden = wasOpen;
    if (!wasOpen) {
      const day = days[Number(button.dataset.day)];
      button.setAttribute('aria-expanded', 'true');
      details.innerHTML = selectedDayMarkup(day, weather, formatter);
      options.onDaySelect?.(day);
    }
  });
}
