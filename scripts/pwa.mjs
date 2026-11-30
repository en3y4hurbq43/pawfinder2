import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const assets = ['/'];
for (const entry of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(js|css|png|jpe?g|webmanifest|woff2?)$/.test(entry.name) || entry.name === 'sw.js') continue;
  assets.push('/' + (entry.parentPath + '/' + entry.name).replaceAll('\\', '/').slice(5));
}
assets.sort();
const hash = createHash('sha256');
for (const asset of assets) hash.update(await readFile(asset === '/' ? 'dist/index.html' : 'dist' + asset));
const worker = await readFile('public/sw.js', 'utf8');
await writeFile('dist/sw.js', 'self.__PAWFINDER_ASSETS__ = ' + JSON.stringify(assets) + ';\n' + worker.replace('__BUILD__', hash.digest('hex').slice(0, 12)));
