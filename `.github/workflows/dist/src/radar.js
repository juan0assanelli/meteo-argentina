const FRAME_ENDPOINT = 'https://api.rainviewer.com/public/weather-maps.json';
const FRAME_HOST = 'https://tilecache.rainviewer.com';
const TILE_SIZE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 7;
const MAX_LATITUDE = 85.05112878;
const REQUEST_WINDOW = 60000;
const REQUEST_BUDGET = 90;
const FRAME_REFRESH = 600000;
const REQUEST_TIMEOUT = 8000;
const radarRequests = [];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrap = (value, length) => ((value % length) + length) % length;

// Web Mercator coordinates use the same tile grid for the base map and radar.
function project(location, zoom) {
  const size = TILE_SIZE * 2 ** zoom;
  const latitude = clamp(location.latitude, -MAX_LATITUDE, MAX_LATITUDE) * Math.PI / 180;
  const longitude = wrap(location.longitude + 180, 360) - 180;
  return {
    x: (longitude + 180) / 360 * size,
    y: (1 - Math.asinh(Math.tan(latitude)) / Math.PI) / 2 * size,
  };
}

function unproject(point, zoom) {
  const size = TILE_SIZE * 2 ** zoom;
  return {
    latitude: Math.atan(Math.sinh(Math.PI * (1 - 2 * clamp(point.y, 0, size) / size))) * 180 / Math.PI,
    longitude: wrap(point.x, size) / size * 360 - 180,
  };
}

function visibleTiles(center, zoom, width, height) {
  const projected = project(center, zoom);
  const xStart = projected.x - width / 2;
  const yStart = projected.y - height / 2;
  const tiles = [];
  const count = 2 ** zoom;

  for (let y = Math.max(0, Math.floor(yStart / TILE_SIZE)); y < Math.min(count, Math.ceil((yStart + height) / TILE_SIZE)); y++) {
    for (let x = Math.floor(xStart / TILE_SIZE); x < Math.ceil((xStart + width) / TILE_SIZE); x++) {
      tiles.push({ x: wrap(x, count), y, left: x * TILE_SIZE - xStart, top: y * TILE_SIZE - yStart });
    }
  }

  return tiles;
}

function readFrames(data) {
  if (data?.host !== FRAME_HOST || !Array.isArray(data.radar?.past)) return [];
  return data.radar.past
    .filter(frame => Number.isSafeInteger(frame?.time) && frame.time > 0 && /^\/v2\/radar\/[a-z\d_-]+$/i.test(frame.path))
    .sort((a, b) => a.time - b.time);
}

export const rainViewerRadar = {
  source: 'RainViewer',
  sourceUrl: 'https://www.rainviewer.com/',

  async listFrames({ signal }) {
    const response = await fetch(FRAME_ENDPOINT, { signal });
    if (!response.ok) throw new Error(`RainViewer ${response.status}`);
    return readFrames(await response.json()).map(frame => ({ ...frame, kind: 'observed' }));
  },

  tileUrl(frame, { zoom, x, y }) {
    return `${FRAME_HOST}${frame.path}/${TILE_SIZE}/${zoom}/${x}/${y}/2/1_1.png`;
  },
};

function tileImage(url) {
  const image = new Image(TILE_SIZE, TILE_SIZE);
  image.alt = '';
  image.draggable = false;
  image.decoding = 'async';
  let timeout;
  const ready = new Promise((resolve) => {
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    timeout = setTimeout(() => {
      image.removeAttribute('src');
      resolve(false);
    }, REQUEST_TIMEOUT);
    image.src = url;
  }).finally(() => {
    clearTimeout(timeout);
    image.onload = null;
    image.onerror = null;
  });
  return { image, ready };
}

function reserveRequests(count) {
  const now = Date.now();
  while (radarRequests.length && radarRequests[0] <= now - REQUEST_WINDOW) radarRequests.shift();
  if (radarRequests.length + count > REQUEST_BUDGET) return false;
  for (let index = 0; index < count; index++) radarRequests.push(now);
  return true;
}

function cacheTile(cache, url, capacity) {
  if (cache.has(url)) {
    const cached = cache.get(url);
    cache.delete(url);
    cache.set(url, cached);
    return cached;
  }
  const tile = tileImage(url);
  cache.set(url, tile);
  tile.ready.then(ok => {
    if (!ok && cache.get(url) === tile) cache.delete(url);
  });
  if (cache.size > capacity) cache.delete(cache.keys().next().value);
  return tile;
}

function placeImage(image, tile) {
  image.style.left = `${tile.left}px`;
  image.style.top = `${tile.top}px`;
  image.style.width = `${tile.size || TILE_SIZE}px`;
  image.style.height = image.style.width;
  return image;
}

export function mountRadar(container, { location, timeZone, hourCycle = 'h23', provider = rainViewerRadar } = {}) {
  const selectedLocation = Number.isFinite(location?.latitude) && Number.isFinite(location?.longitude)
    ? location
    : { latitude: 43.0647, longitude: -2.4898, name: 'Arrasate/Mondragón' };
  const timeFormatter = new Intl.DateTimeFormat('es-ES', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
    timeZone: timeZone || location?.timezone || 'Europe/Madrid',
    hourCycle: hourCycle === 'h12' ? 'h12' : 'h23',
  });

  const view = document.createElement('section');
  view.className = 'meteo-pane radar-pane';
  view.innerHTML = `
    <div class="meteo-pane-heading">
      <div>
        <h2>Precipitación observada</h2>
        <p>Imágenes de las últimas dos horas.</p>
      </div>
      <button type="button" class="meteo-control" data-radar-refresh>Actualizar imágenes</button>
    </div>
    <div class="radar-map" tabindex="0" role="region" aria-label="Mapa de radar. Usa las flechas para desplazarlo y los signos más y menos para acercar o alejar.">
      <div class="radar-layers" aria-hidden="true">
        <div class="radar-base"></div>
        <div class="radar-overlay"></div>
        <span class="radar-marker"></span>
      </div>
      <div class="radar-zoom">
        <button type="button" class="meteo-control" data-radar-zoom-in aria-label="Acercar">+</button>
        <button type="button" class="meteo-control" data-radar-zoom-out aria-label="Alejar">−</button>
        <button type="button" class="meteo-control" data-radar-center aria-label="Centrar en tu ubicación">◎</button>
      </div>
      <div class="radar-map-credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
        <span aria-hidden="true"> · </span>
        <a data-radar-source target="_blank" rel="noopener"></a>
      </div>
    </div>
    <div class="radar-timeline">
      <button type="button" class="meteo-control" data-radar-play disabled>Reproducir</button>
      <label class="radar-range">Hora de la imagen
        <input type="range" min="0" max="0" value="0" disabled>
      </label>
      <output data-radar-time>—</output>
    </div>
    <div class="radar-notes">
      <span class="radar-status" role="status">Cargando las imágenes de radar…</span>
      <span data-radar-note>Hora de generación de la imagen</span>
    </div>
  `;
  container.replaceChildren(view);
  const map = view.querySelector('.radar-map');
  const layers = view.querySelector('.radar-layers');
  const base = view.querySelector('.radar-base');
  const overlay = view.querySelector('.radar-overlay');
  const marker = view.querySelector('.radar-marker');
  const status = view.querySelector('.radar-status');
  const time = view.querySelector('[data-radar-time]');
  const play = view.querySelector('[data-radar-play]');
  const refresh = view.querySelector('[data-radar-refresh]');
  const source = view.querySelector('[data-radar-source]');
  source.href = provider.sourceUrl;
  source.textContent = `Radar de ${provider.source}`;
  const radarNote = view.querySelector('[data-radar-note]');
  const basqueLabel = `${selectedLocation.region || ''} ${selectedLocation.name || ''}`;
  if (/euskadi|basque|país vasco|gipuzkoa|guipúzcoa|arrasate|mondragón|bizkaia|vizcaya|álava|araba/i.test(basqueLabel)) {
    const officialRadar = document.createElement('a');
    officialRadar.href = 'https://www.euskalmet.euskadi.eus/observacion/radar-kapildui-precipitaciones/';
    officialRadar.target = '_blank';
    officialRadar.rel = 'noopener';
    officialRadar.textContent = 'Abrir radar de Kapildui (Euskalmet)';
    view.querySelector('.radar-notes').append(officialRadar);
  }
  const zoomIn = view.querySelector('[data-radar-zoom-in]');
  const zoomOut = view.querySelector('[data-radar-zoom-out]');
  const slider = view.querySelector('input[type="range"]');
  const baseCache = new Map();
  const radarCache = new Map();
  const lifecycle = new AbortController();
  const on = (target, event, callback) => target.addEventListener(event, callback, { signal: lifecycle.signal });

  let center = selectedLocation;
  let zoom = 6;
  let radarTiles = [];
  let radarZoom = zoom;
  let frames = [];
  let selectedFrame = 0;
  let renderedFrame = null;
  let generation = 0;
  let playTimer;
  let playing = false;
  let refreshing = false;
  let drag = null;

  function stopPlayback() {
    playing = false;
    clearTimeout(playTimer);
    play.textContent = 'Reproducir';
    play.setAttribute('aria-pressed', 'false');
  }

  async function drawFrame() {
    const thisGeneration = ++generation;
    const frame = frames[selectedFrame];
    if (!frame || !radarTiles.length) return false;

    const requests = radarTiles.map(tile => ({
      tile, url: provider.tileUrl(frame, { zoom: radarZoom, x: tile.x, y: tile.y }),
    }));
    const newRequests = new Set(requests.filter(({ url }) => !radarCache.has(url)).map(({ url }) => url));
    if (!reserveRequests(newRequests.size)) {
      status.textContent = 'Límite temporal de imágenes. Vuelve a intentarlo en un minuto.';
      return false;
    }

    const entries = requests.map(({ tile, url }) => ({ tile, ...cacheTile(radarCache, url, REQUEST_BUDGET) }));
    const loaded = await Promise.all(entries.map(entry => entry.ready));
    if (thisGeneration !== generation || lifecycle.signal.aborted) return false;

    const images = entries.flatMap(({ image, tile }, index) => loaded[index] ? [placeImage(image, tile)] : []);
    if (!images.length) {
      status.textContent = 'Esta imagen de radar no está disponible.';
      return false;
    }

    renderedFrame = frame;
    overlay.replaceChildren(...images);
    time.textContent = timeFormatter.format(frame.time * 1000);
    slider.setAttribute('aria-valuetext', time.textContent);
    const type = frame.kind === 'forecast' ? 'Imagen prevista' : 'Imagen observada';
    status.textContent = images.length < entries.length
      ? `${type} con cobertura parcial.`
      : `${type} ${selectedFrame + 1} de ${frames.length}`;
    return true;
  }

  function drawMap() {
    const width = map.clientWidth;
    const height = map.clientHeight;
    if (!width || !height || lifecycle.signal.aborted) return;

    const tiles = visibleTiles(center, zoom, width, height);
    radarZoom = zoom;
    let radarScale = 1;
    radarTiles = tiles;
    // Large viewports use a lower-resolution overlay so one loop fits the provider's limit.
    while (radarZoom > 1 && radarTiles.length > 6) {
      --radarZoom;
      radarScale *= 2;
      radarTiles = visibleTiles(center, radarZoom, width / radarScale, height / radarScale).map(tile => ({
        ...tile, left: tile.left * radarScale, top: tile.top * radarScale, size: TILE_SIZE * radarScale,
      }));
    }
    layers.style.transform = '';
    base.replaceChildren(...tiles.map(tile => placeImage(
      cacheTile(baseCache, `https://tile.openstreetmap.org/${zoom}/${tile.x}/${tile.y}.png`, 28).image,
      tile,
    )));
    overlay.replaceChildren();
    renderedFrame = null;
    time.textContent = '—';

    const point = project(center, zoom);
    const pin = project(selectedLocation, zoom);
    const worldSize = TILE_SIZE * 2 ** zoom;
    marker.style.left = `${width / 2 + wrap(pin.x - point.x + worldSize / 2, worldSize) - worldSize / 2}px`;
    marker.style.top = `${height / 2 + pin.y - point.y}px`;
    marker.title = selectedLocation.name || 'Tu ubicación';
    zoomIn.disabled = zoom >= MAX_ZOOM;
    zoomOut.disabled = zoom <= MIN_ZOOM;
    drawFrame();
  }

  function setZoom(delta) {
    const next = clamp(zoom + delta, MIN_ZOOM, MAX_ZOOM);
    if (next === zoom) return;
    zoom = next;
    drawMap();
  }

  function pan(dx, dy) {
    const point = project(center, zoom);
    center = unproject({ x: point.x + dx, y: point.y + dy }, zoom);
    drawMap();
  }

  async function selectFrame(index) {
    selectedFrame = index;
    slider.value = String(index);
    slider.setAttribute('aria-valuetext', timeFormatter.format(frames[index].time * 1000));
    const shown = await drawFrame();
    if (!shown && selectedFrame === index && renderedFrame && !lifecycle.signal.aborted) {
      const shownIndex = frames.indexOf(renderedFrame);
      if (shownIndex >= 0) {
        slider.value = String(shownIndex);
        selectedFrame = shownIndex;
        slider.setAttribute('aria-valuetext', timeFormatter.format(renderedFrame.time * 1000));
      }
    }
    return shown;
  }

  async function advance() {
    if (!playing || document.hidden) return;
    const next = (selectedFrame + 1) % frames.length;
    const shown = await selectFrame(next);
    if (playing && shown) {
      playTimer = setTimeout(advance, 700);
    } else if (!shown) {
      stopPlayback();
    }
  }

  async function refreshFrames() {
    if (refreshing || lifecycle.signal.aborted) return;
    refreshing = true;
    refresh.disabled = true;
    const controller = new AbortController();
    const abort = () => controller.abort();
    lifecycle.signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, REQUEST_TIMEOUT);
    try {
      const latest = await provider.listFrames({ signal: controller.signal });
      if (!latest.length) throw new Error('Empty frame collection');
      if (lifecycle.signal.aborted) return;
      const previousTime = renderedFrame?.time;
      frames = latest;
      radarNote.textContent = frames.some(frame => frame.kind === 'forecast')
        ? 'Hora del fotograma observado o previsto'
        : 'Hora de generación de la imagen · sin capa de previsión';
      play.disabled = frames.length < 2;
      slider.disabled = frames.length < 2;
      slider.max = String(frames.length - 1);
      const previousIndex = playing ? frames.findIndex(frame => frame.time === previousTime) : -1;
      const latestObserved = frames.filter(frame => frame.kind === 'observed').at(-1);
      const observedIndex = frames.indexOf(latestObserved);
      await selectFrame(previousIndex >= 0 ? previousIndex : Math.max(0, observedIndex));
    } catch {
      if (!lifecycle.signal.aborted) {
        status.textContent = frames.length
          ? 'No se pudo actualizar el radar. Se conservan las imágenes cargadas.'
          : 'El radar no está disponible. Puedes volver a intentarlo.';
      }
    } finally {
      clearTimeout(timer);
      lifecycle.signal.removeEventListener('abort', abort);
      refreshing = false;
      refresh.disabled = false;
    }
  }

  on(zoomIn, 'click', () => setZoom(1));
  on(zoomOut, 'click', () => setZoom(-1));
  on(view.querySelector('[data-radar-center]'), 'click', () => {
    center = selectedLocation;
    drawMap();
  });
  on(slider, 'input', () => {
    stopPlayback();
    selectFrame(Number(slider.value));
  });
  on(play, 'click', () => {
    if (playing) {
      stopPlayback();
      return;
    }
    playing = true;
    play.textContent = 'Pausar';
    play.setAttribute('aria-pressed', 'true');
    advance();
  });
  on(refresh, 'click', refreshFrames);

  on(map, 'keydown', event => {
    const step = 80;
    const move = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    }[event.key];
    if (event.target !== map || !(move || ['+', '=', '-'].includes(event.key))) return;
    event.preventDefault();
    if (move) pan(...move);
    else setZoom(event.key === '-' ? -1 : 1);
  });

  on(map, 'pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button, a')) return;
    map.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY };
    map.classList.add('radar-map-dragging');
  });
  on(map, 'pointermove', event => {
    if (drag && event.isPrimary) {
      layers.style.transform = `translate(${event.clientX - drag.x}px, ${event.clientY - drag.y}px)`;
    }
  });
  on(map, 'pointerup', event => {
    if (!drag || !event.isPrimary) return;
    const dx = drag.x - event.clientX;
    const dy = drag.y - event.clientY;
    drag = null;
    map.classList.remove('radar-map-dragging');
    if (dx || dy) pan(dx, dy);
  });
  on(map, 'pointercancel', () => {
    drag = null;
    map.classList.remove('radar-map-dragging');
    layers.style.transform = '';
  });

  on(document, 'visibilitychange', () => {
    if (document.hidden) stopPlayback();
  });
  on(window, 'online', refreshFrames);

  const resizeObserver = new ResizeObserver(drawMap);
  resizeObserver.observe(map);
  const refreshTimer = setInterval(() => {
    if (!document.hidden) refreshFrames();
  }, FRAME_REFRESH);
  drawMap();
  refreshFrames();

  return () => {
    lifecycle.abort();
    stopPlayback();
    resizeObserver.disconnect();
    clearInterval(refreshTimer);
    ++generation;
  };
}
