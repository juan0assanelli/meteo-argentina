const CACHE_VERSION = 'e7e1ffc7aed4';
const scope = new URL(self.registration.scope);
const cachePrefix = `meteo-argentina:${scope.pathname}:`;
const cacheName = `${cachePrefix}${CACHE_VERSION}`;
const shell = [
  './index.html',
  './manifest.webmanifest',
  './src/app.js',
  './src/app.css',
  './src/icons.js',
  './src/charts.js',
  './src/charts.css',
  './src/weather.js',
  './src/radar.js',
  './src/alerts.js',
  './src/radar-alerts.css',
  './src/station.js',
  './src/storage.js',
  './assets/patagonia.webp',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-192.png',
  './assets/icon-maskable-512.png',
];
const shellURLs = new Set(shell.map((path) => new URL(path, scope).href));
const indexURL = new URL('./index.html', scope).href;
const indexPath = new URL(indexURL).pathname;

async function serveShell(request, key) {
  const cache = await caches.open(cacheName);
  if (CACHE_VERSION !== 'dev') return (await cache.match(key)) || fetch(request);

  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(key, response.clone()).catch(() => undefined);
    return response;
  } catch (error) {
    const saved = await cache.match(key);
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('install', (event) => {
  const requests = [...shellURLs].map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const previousVersions = names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(previousVersions.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  if (request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === indexPath)) {
    event.respondWith(serveShell(request, indexURL));
  } else if (shellURLs.has(url.href)) {
    event.respondWith(serveShell(request, url.href));
  }
});
