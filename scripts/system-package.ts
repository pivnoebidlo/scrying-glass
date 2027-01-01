// Developer tooling for unsigned build trees, before Electron packaging.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { installedModules } from '../src/main/systemModules.ts';

const [, , action, family, directory] = process.argv;
if (!directory || !family || !/^[a-z0-9-]+$/.test(family) || !['split', 'attach'].includes(action!))
  throw Error('Usage: npm run systems:package -- split|attach <family> <directory>');
const root = resolve(directory);
const host = join(root, 'out');
const pack = join(root, family);
const split = action === 'split';
const source = split ? resolve('out') : host;
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (split && !installedModules(join(source, 'main'), version).includes(family))
  throw Error('Build the application with this system first');

const files = new Map<string, Buffer>();
let release: number | undefined;
for (const part of ['main', 'renderer']) {
  const catalog = JSON.parse(readFileSync(join(source, part, 'system-catalog.json'), 'utf8'));
  const entry = catalog.modules.find((m: { family: string }) => m.family === family);
  if (catalog.api !== 1 || catalog.host !== version || !entry?.files.length ||
      !Number.isSafeInteger(entry.release) || entry.release < 1 || (release && release !== entry.release))
    throw Error('Incompatible system catalog');
  release = entry.release;
  // Only the host chooses destinations and expected bytes. Verify all before writing.
  for (const { file, sha256 } of entry.files) {
    if (!/^(assets\/)?[\w.-]+\.(js|css)$/.test(file)) throw Error('Invalid path');
    const path = join(part, file);
    const bytes = readFileSync(join(split ? source : pack, path));
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw Error('Incompatible file: ' + path);
    files.set(path, bytes);
  }
}
if (split) {
  mkdirSync(root);
  cpSync(source, host, { recursive: true, filter: path => !files.has(relative(source, path)) });
}
for (const [path, bytes] of files) {
  const dest = join(split ? pack : host, path);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, bytes, { flag: 'wx' });
}
if (installedModules(join(host, 'main'), version).includes(family) === split)
  throw Error('Unexpected module state');
console.log(family, release, split ? 'separated' : 'attached', files.size, 'files', root);
