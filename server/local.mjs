import { createServer } from 'node:http';
import { once } from 'node:events';
import { Readable } from 'node:stream';
import { readFile, mkdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { resolve, sep, extname } from 'node:path';
import { handleAppRequest } from './app.mjs';
import { serveBreeds } from './breeds.mjs';

const dbPath = resolve(process.env.PAWFINDER_DB || 'data/pawfinder.db');
await mkdir(resolve(dbPath, '..'), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec('CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, payload TEXT NOT NULL)');
const select = db.prepare('SELECT payload FROM reports ORDER BY created_at DESC LIMIT 100');
const selectById = db.prepare('SELECT payload FROM reports WHERE id = ?');
const insert = db.prepare('INSERT INTO reports VALUES (?, ?, ?)');
const store = {
  list: () => select.all().map(row => JSON.parse(row.payload)),
  find(id) {
    const row = selectById.get(id);
    return row && JSON.parse(row.payload);
  },
  add: report => insert.run(report.id, report.createdAt, JSON.stringify(report)),
};
const root = resolve('dist');
const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || '0.0.0.0';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

const server = createServer(async (incoming, outgoing) => {
  try {
    const url = new URL('http://' + incoming.headers.host + incoming.url);
    const options = { method: incoming.method, headers: incoming.headers };
    if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
      options.body = Readable.toWeb(incoming);
      options.duplex = 'half';
    }
    const request = new Request(url, options);
    const response = url.pathname === '/api/razas'
      ? incoming.method === 'GET' ? await serveBreeds(request) : new Response(null, { status: 405, headers: { Allow: 'GET' } })
      : await handleAppRequest(request, store);
    if (response) {
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    if (!['GET', 'HEAD'].includes(incoming.method)) { outgoing.writeHead(405).end(); return; }
    const path = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!path.startsWith(root + sep)) { outgoing.writeHead(404).end(); return; }
    try {
      const contents = await readFile(path);
      outgoing.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      outgoing.end(incoming.method === 'HEAD' ? undefined : contents);
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error;
      outgoing.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      outgoing.end('Página no encontrada.');
    }
  } catch (error) {
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500, { 'Content-Type': 'application/json' });
    outgoing.end(JSON.stringify({ error: 'No se pudo completar la solicitud.' }));
  }
});

async function start() {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT debe ser un número entero entre 0 y 65535.');
  }

  const lastPort = process.env.PORT ? port : 8090;
  for (let candidate = port; candidate <= lastPort; candidate++) {
    try {
      await once(server.listen(candidate, host), 'listening');
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
      if (candidate === lastPort) {
        const occupied = port === lastPort ? `El puerto ${port} está ocupado.` : `Los puertos ${port} a ${lastPort} están ocupados.`;
        throw new Error(occupied + ' Configura PORT con un puerto disponible y vuelve a ejecutar npm start.');
      }
      continue;
    }

    if (candidate !== port) console.log(`El puerto ${port} está ocupado. Se usará el puerto ${candidate}.`);
    console.log('PawFinder · http://localhost:' + server.address().port);
    return;
  }
}

try {
  await start();
} catch (error) {
  console.error('PawFinder · ' + error.message);
  db.close();
  process.exitCode = 1;
}
