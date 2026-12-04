import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const manifestURL = new URL('manifest.webmanifest', root);

test('el manifiesto se instala desde una subruta e incluye iconos de ambos tamaños', async () => {
  const manifest = JSON.parse(await readFile(manifestURL, 'utf8'));
  const published = new URL('https://example.test/meteo-argentina/manifest.webmanifest');
  for (const property of ['id', 'start_url', 'scope']) {
    assert.equal(new URL(manifest[property], published).pathname, '/meteo-argentina/');
  }
  assert.equal(manifest.display, 'standalone');
  for (const purpose of ['any', 'maskable']) {
    for (const size of [192, 512]) {
      const icon = manifest.icons.find((entry) => entry.purpose === purpose && entry.sizes === `${size}x${size}`);
      assert.equal(icon?.type, 'image/png');
      const png = await readFile(new URL(icon.src, manifestURL));
      assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
      assert.equal(png.readUInt32BE(16), size);
      assert.equal(png.readUInt32BE(20), size);
    }
  }
});

test('el servidor entrega la PWA y sus MIME desde la misma subruta que GitHub Pages', { timeout: 10000 }, async (context) => {
  const basePath = '/meteo-argentina/';
  const server = spawn(process.execPath, [fileURLToPath(new URL('server.mjs', root))], {
    env: { ...process.env, METEO_HOST: '127.0.0.1', METEO_PORT: '0', METEO_BASE_PATH: basePath },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  context.after(() => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    server.kill();
    return once(server, 'exit');
  });

  const readline = createInterface({ input: server.stdout });
  const [line] = await Promise.race([
    once(readline, 'line'),
    once(server, 'exit').then(() => assert.fail('El servidor terminó antes de iniciar.')),
  ]);
  const url = new URL(line.match(/http:\/\/\S+/)[0]);
  assert.equal(url.pathname, basePath);
  const responses = await Promise.all(['./', 'manifest.webmanifest', 'sw.js', 'src/app.css', 'assets/icon-192.png', 'package.json', '/']
    .map((path) => fetch(new URL(path, url))));
  const expectedTypes = ['text/html', 'application/manifest+json', 'text/javascript', 'text/css', 'image/png'];
  expectedTypes.forEach((type, index) => {
    assert.equal(responses[index].status, 200);
    assert.equal(responses[index].headers.get('content-type').split(';')[0], type);
  });
  assert.deepEqual(responses.slice(expectedTypes.length).map((response) => response.status), [404, 404]);
  const redirect = await fetch(new URL(`${basePath.slice(0, -1)}?prueba=1`, url), { redirect: 'manual' });
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), `${basePath}?prueba=1`);
  assert.equal((await fetch(new URL('sw.js', url), { method: 'HEAD' })).status, 200);
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
});
