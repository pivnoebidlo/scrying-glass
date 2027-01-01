import { createHash, createPublicKey, verify } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installedModules } from './systemModules.ts';

const parts = ['main', 'renderer'] as const;
export const updateLimit = 32 * 1024 * 1024;
type Entry = { family: string; release: number; files: { file: string; sha256: string }[] };
type Catalog = { runtime: string; api: number; host: string; modules: Entry[] };
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const catalogPath = (root: string, part: string) => join(root, part, 'system-catalog.json');

// A signed delta targets the exact pair of original catalogs. Paths always
// come from the bundled application, never from the update.
function layout(root: string, host: string, family: string) {
  if (!installedModules(join(root, 'main'), host).includes(family)) throw Error('Missing base system');
  const files: string[] = [];
  const base: string[] = [];
  const targets = parts.map(part => {
    const bytes = readFileSync(catalogPath(root, part));
    base.push(digest(bytes));
    const catalog: Catalog = JSON.parse(bytes.toString());
    const entry = catalog.modules.find(m => m.family === family)!;
    for (const { file } of entry.files) files.push(join(part, file));
    return { part, catalog, entry };
  });
  return { files, base, targets, release: targets[0]!.entry.release };
}

export function updatePayload(root: string, host: string, family: string, release: number, candidate: string) {
  const source = layout(root, host, family);
  if (!Number.isSafeInteger(release) || release <= source.release) throw Error('Expected newer release');
  const next = layout(candidate, host, family);
  if (source.targets.some(({ catalog }, i) => !catalog.runtime || catalog.runtime !== next.targets[i]!.catalog.runtime) ||
      JSON.stringify([...source.files].sort()) !== JSON.stringify([...next.files].sort()))
    throw Error('Candidate requires a different runtime');
  const files = source.files.map(file => readFileSync(join(candidate, file)).toString('base64'));
  const payload = Buffer.from(JSON.stringify({ format: 'sg-system-1', family, release, base: source.base, files }));
  if (payload.length + 64 > updateLimit) throw Error('System update too large');
  return payload;
}

export function checkUpdate(root: string, host: string, key: string, packet: Buffer) {
  if (packet.length <= 64 || packet.length > updateLimit) throw Error('Invalid update size');
  const payload = packet.subarray(64);
  const publicKey = createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' });
  if (publicKey.asymmetricKeyType !== 'ed25519' || !verify(null, payload, publicKey, packet.subarray(0, 64)))
    throw Error('Invalid system signature');
  const data = JSON.parse(payload.toString());
  if (data.format !== 'sg-system-1' || typeof data.family !== 'string') throw Error('Unknown update format');
  const source = layout(root, host, data.family);
  if (JSON.stringify(data.base) !== JSON.stringify(source.base) ||
      !Number.isSafeInteger(data.release) || data.release <= source.release ||
      !Array.isArray(data.files) || data.files.length !== source.files.length)
    throw Error('Incompatible system update');
  const files = source.files.map((file, i) => {
    const encoded = data.files[i];
    if (typeof encoded !== 'string' || !encoded) throw Error('Missing system file');
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.toString('base64') !== encoded) throw Error('Invalid system file');
    return { file, bytes };
  });
  return { targets: source.targets, files, release: data.release as number, family: data.family as string };
}

export function readPacket(packet: string) {
  const stat = statSync(packet);
  if (!stat.isFile() || stat.size > updateLimit) throw Error('Invalid update file');
  return readFileSync(packet);
}

// Electron's cpSync cannot copy an ASAR directory. Directory enumeration
// and individual reads work for both the packaged app and an unpacked build.
function copyBundledTree(source: string, dest: string) {
  mkdirSync(dest);
  for (const name of readdirSync(source)) {
    const from = join(source, name);
    const to = join(dest, name);
    if (statSync(from).isDirectory()) copyBundledTree(from, to);
    else writeFileSync(to, readFileSync(from), { flag: 'wx' });
  }
}

// Build a fresh private tree from trusted application files on every launch.
// Never load executable files from a previous session or modify the app bundle.
export function stageUpdate(root: string, host: string, key: string, packet: Buffer, temp: string) {
  const update = checkUpdate(root, host, key, packet);
  const dir = mkdtempSync(join(temp, 'sg-system-'));
  try {
    for (const part of [...parts, 'preload'])
      copyBundledTree(join(root, part), join(dir, part));
    for (const { file, bytes } of update.files) writeFileSync(join(dir, file), bytes);
    for (const { part, catalog, entry } of update.targets) {
      entry.release = update.release;
      for (const item of entry.files) item.sha256 = digest(readFileSync(join(dir, part, item.file)));
      writeFileSync(catalogPath(dir, part), JSON.stringify(catalog));
    }
    if (!installedModules(join(dir, 'main'), host).includes(update.family)) throw Error('Incomplete update');
    return dir;
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

export function systemBuild(root: string) {
  return digest(Buffer.concat(parts.map(part => createHash('sha256')
    .update(readFileSync(catalogPath(root, part))).digest())));
}
