import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./', import.meta.url));
const host = process.env.METEO_HOST || '0.0.0.0';
const port = Number(process.env.METEO_PORT || 3000);
const basePath = process.env.METEO_BASE_PATH || '/';
if (!/^\/(?:[\w-]+\/)*$/.test(basePath)) {
  throw new Error('METEO_BASE_PATH debe comenzar y terminar con /, por ejemplo /meteo-argentina/.');
}
const types = {
  '': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const publicRootFiles = new Set(['/index.html', '/manifest.webmanifest', '/sw.js', '/LICENSE', '/ATRIBUCIONES.md']);

function sendText(response, status, message) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(message);
}

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    sendText(response, 405, 'Método no permitido.');
    return;
  }

  let url;
  let pathname;
  try {
    url = new URL(request.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendText(response, 400, 'Dirección inválida.');
    return;
  }

  if (basePath !== '/' && pathname === basePath.slice(0, -1)) {
    response.writeHead(308, { Location: `${basePath}${url.search}` });
    response.end();
    return;
  }
  if (!pathname.startsWith(basePath)) {
    sendText(response, 404, 'Archivo no encontrado.');
    return;
  }
  const asset = pathname === basePath ? '/index.html' : `/${pathname.slice(basePath.length)}`;
  const file = resolve(root, `.${asset}`);
  const contentType = types[extname(file)];
  const inside = file.startsWith(`${resolve(root)}${sep}`);
  const isPublic = publicRootFiles.has(asset) || /^\/(?:assets|src)\/[\w./-]+$/.test(asset);
  if (!inside || !isPublic || !contentType || /(?:^|\/)\./.test(asset)) {
    sendText(response, 404, 'Archivo no encontrado.');
    return;
  }

  try {
    const info = await stat(file);
    if (!info.isFile()) {
      sendText(response, 404, 'Archivo no encontrado.');
      return;
    }
    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Length': info.size,
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    sendText(response, 404, 'Archivo no encontrado.');
  }
});

server.on('error', (error) => {
  console.error(`No se pudo iniciar Meteo Argentina en el puerto ${port}. ${error.message}`);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  const address = server.address();
  const hostname = ['0.0.0.0', '::'].includes(host) ? 'localhost' : host;
  const urlHost = hostname.includes(':') ? `[${hostname}]` : hostname;
  const url = `http://${urlHost}:${address.port}${basePath}`;
  console.log(`Meteo Argentina está disponible en ${url}`);
});
