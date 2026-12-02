// локальний статичний сервер для розробки й тестів: лише цей мак, без кешу, без прихованих файлів.
// node scripts/serve.js [порт] [тека]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageVersion, withVersion } from './build.js';

// друга опція — тека, яку віддавати (для тестів зібраного сайту: dist-e2e); без неї — сам репозиторій
const root = process.argv[3] ? resolve(process.argv[3]) + sep : fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2] ?? 4173);
const host = '127.0.0.1';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

createServer(async (request, response) => {
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  } catch {
    // кривий запит (наприклад, обірваний %-код) — відповідаємо 400, а не валимо весь сервер
    response.writeHead(400).end('Bad request');
    return;
  }
  const isHidden = path.split(sep).some((part) => part.startsWith('.') || part === 'node_modules');
  const file = join(root, path.endsWith(sep) ? path + 'index.html' : path);

  if (isHidden || !file.startsWith(root)) {
    response.writeHead(404).end('Not found');
    return;
  }

  try {
    // у сторінці — номер версії з package.json, як у зібраному сайті (build.js); у вже зібраній (dist-e2e) заглушки немає
    const raw = await readFile(file);
    const body = extname(file) === '.html' ? withVersion(raw.toString('utf8'), await packageVersion()) : raw;
    response.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, host, () => {
  console.log(`Nomometro: http://localhost:${port}`);
});
