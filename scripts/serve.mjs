import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../public', import.meta.url)));
const port = Number(process.env.PORT ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};

createServer(async (request, response) => {
  let path;
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    path = resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
  } catch {
    response.writeHead(400).end('Bad request');
    return;
  }
  if (!path.startsWith(root + sep)) {
    response.writeHead(404).end('Not found');
    return;
  }
  const file = await stat(path).catch(() => null);
  if (!file?.isFile()) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, {
    'Content-Type': types[extname(path)] ?? 'application/octet-stream',
    'Content-Length': file.size,
    'Cache-Control': 'no-store'
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(path);
  stream.on('error', () => response.destroy());
  stream.pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`CPU Scheduling Studio at http://localhost:${port}`));
