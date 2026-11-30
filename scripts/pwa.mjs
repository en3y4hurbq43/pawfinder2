import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';

const clientDir = resolve(process.argv[2] || 'dist');
const serverDir = process.argv[3] && resolve(process.argv[3]);
const assets = ['/'];
for (const entry of await readdir(clientDir, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.(js|css|png|jpe?g|webmanifest|woff2?)$/.test(entry.name) || entry.name === 'sw.js') continue;
  assets.push('/' + relative(clientDir, resolve(entry.parentPath, entry.name)).replaceAll('\\', '/'));
}
assets.sort();
const hash = createHash('sha256');
for (const asset of assets.slice(1)) hash.update(await readFile(clientDir + asset));
if (serverDir) {
  const files = await readdir(serverDir, { recursive: true, withFileTypes: true });
  const paths = files.filter(entry => entry.isFile()).map(entry => resolve(entry.parentPath, entry.name));
  for (const path of paths.sort()) hash.update(await readFile(path));
} else {
  hash.update(await readFile(resolve(clientDir, 'index.html')));
}
const worker = await readFile('public/sw.js', 'utf8');
hash.update(worker);
await writeFile(resolve(clientDir, 'sw.js'), 'self.__PAWFINDER_ASSETS__ = ' + JSON.stringify(assets) + ';\n' + worker.replace('__BUILD__', hash.digest('hex').slice(0, 12)));
