import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const assets = {};
for (const entry of await readdir('dist', { recursive: true, withFileTypes: true })) {
  const type = types[extname(entry.name)];
  if (!entry.isFile() || !type) continue;
  const path = (entry.parentPath + '/' + entry.name).replaceAll('\\', '/').slice(4);
  if (path.startsWith('/server/')) continue;
  assets[path] = [type, (await readFile('dist' + path)).toString('base64')];
}
await mkdir('dist/server', { recursive: true });
const seeds = await readFile('src/data/ejemplos.json', 'utf8');
const app = await readFile('server/app.mjs', 'utf8');
const worker = await readFile('server/worker.mjs', 'utf8');
await writeFile('dist/server/index.js',
  'const examples = ' + seeds.trim() + ';\nconst assets = ' + JSON.stringify(assets) + ';\n' +
  app.replace(/^import [^\n]+\n/, '') + worker.replace(/^import [^\n]+\n/, ''));
