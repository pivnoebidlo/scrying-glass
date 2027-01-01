import { createServer } from 'node:http';
import { handler } from '../server/src/http';
import { Repo } from '../server/src/repo';
import { beginTrial, packetPath, systemFeed } from '../src/main/systemFeed';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { checkUpdate, stageUpdate, systemBuild, updatePayload } from '../src/main/systemUpdate';
import { installedModules } from '../src/main/systemModules';

function fixture() {
  const temp = mkdtempSync(join(tmpdir(), 'sg-signed-'));
  onTestFinished(() => rmSync(temp, { recursive: true, force: true }));
  const root = join(temp, 'base');
  const candidate = join(temp, 'candidate');
  const packet = join(temp, 'update');
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const key = publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  mkdirSync(join(root, 'preload'), { recursive: true });
  for (const part of ['main', 'renderer']) {
    const file = 'system-test-plugin.js';
    for (const dir of [root, candidate]) {
      const sha256 = createHash('sha256').update(dir === root ? 'v1' : 'v2').digest('hex');
      const catalog = { runtime: 'core', api: 1, host: '1', modules: [{ family: 'test', release: 1, files: [{ file, sha256 }] }] };
      mkdirSync(join(dir, part), { recursive: true });
      writeFileSync(join(dir, part, file), dir === root ? 'v1' : 'v2');
      writeFileSync(join(dir, part, 'system-catalog.json'), JSON.stringify(catalog));
    }
  }
  const body = updatePayload(root, '1', 'test', 2, candidate);
  const bytes = Buffer.concat([sign(null, body, privateKey), body]);
  writeFileSync(packet, bytes);
  return { temp, root, candidate, packet, key, bytes, body, privateKey };
}

it('stages both halves and leaves the original release available for rollback', () => {
  const { root, temp, packet, key, candidate } = fixture();
  const staged = stageUpdate(root, '1', key, readFileSync(packet), temp);
  for (const part of ['main', 'renderer']) {
    const code = (dir: string) => readFileSync(join(dir, part, 'system-test-plugin.js'), 'utf8');
    expect(code(root)).toBe('v1');
    expect(code(staged)).toBe('v2');
  }
  expect(installedModules(join(staged, 'main'), '1')).toEqual(['test']);
  expect(() => updatePayload(staged, '1', 'test', 2, candidate)).toThrow('newer');
});

it('rejects tampering and an untrusted author before reading the payload', () => {
  const { root, key, bytes, body } = fixture();
  const other = generateKeyPairSync('ed25519').privateKey;
  const forged = Buffer.concat([sign(null, body, other), body]);
  expect(() => checkUpdate(root, '1', key, forged)).toThrow('signature');
  bytes[bytes.length - 1] = 0;
  expect(() => checkUpdate(root, '1', key, bytes)).toThrow('signature');
  expect(() => checkUpdate(root, '1', key, bytes.subarray(0, 64))).toThrow('size');
});

it('rejects signed incompatible, incomplete and downgraded releases', () => {
  const { root, key, bytes, body, privateKey } = fixture();
  expect(() => checkUpdate(root, '2', key, bytes)).toThrow('base');
  for (const change of [{ base: [] }, { files: [] }, { release: 1 }, { release: 0 }]) {
    const altered = Buffer.from(JSON.stringify({ ...JSON.parse(body.toString()), ...change }));
    const signed = Buffer.concat([sign(null, altered, privateKey), altered]);
    expect(() => checkUpdate(root, '1', key, signed)).toThrow('Incompatible');
  }
});

it('delivers signed rules over the repository HTTP API only on demand', async () => {
  const { root, temp, key, bytes } = fixture();
  const id = 'system-updates/' + systemBuild(root) + '.sgmodule';
  let served: Buffer | null = null;
  let requests = 0;
  const repo = new Repo({
    async head(path) {
      requests++;
      return path === id && served ? { size: served.length } : null;
    },
    async get(path) { return path === id ? served : null; },
    async put() { throw Error('read only'); },
    async del() { throw Error('read only'); },
    presign() { throw Error('no redirect'); },
  }, { maxSize: 1024, maxPerAuthor: 1 });
  const server = createServer(handler(repo, { admin: '', ratePerMinute: 30, trustProxy: false }));
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  onTestFinished(() => { server.close(); });
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('No server');
  let off = true;
  const feed = systemFeed(root, '1', key, temp, 'http://127.0.0.1:' + address.port, () => off, false);
  expect((await feed('check')).offline).toBe(true);
  expect(requests).toBe(0);
  off = false;
  expect((await feed('check')).available).toBeUndefined();
  served = Buffer.from(bytes);
  served[0] = (served[0] ?? 0) ^ 1;
  await expect(feed('check')).rejects.toThrow('signature');
  await expect(feed('install')).rejects.toThrow();
  served = bytes;
  expect((await feed('check')).available).toEqual({ family: 'test', release: 2 });
  expect(requests).toBe(3);
  off = true;
  await expect(feed('install')).rejects.toThrow();
  off = false;
  expect(await feed('install')).toMatchObject({ installed: true, restart: true });
  expect(readFileSync(packetPath(temp))).toEqual(bytes);
  expect((await feed('check')).available).toBeUndefined();
  expect(await feed('rollback')).toMatchObject({ installed: false, restart: true });
});

it('clears successful trials and disables a release after an interrupted launch', () => {
  const { packet, bytes } = fixture();
  const marker = packet + '.starting';
  const ready = beginTrial(packet, bytes)!;
  expect(beginTrial(packet, bytes)).toBeNull();
  expect(readFileSync(packet)).toEqual(bytes);
  ready();
  expect(existsSync(marker)).toBe(false);
  beginTrial(packet, bytes);
  writeFileSync(marker, readFileSync(marker, 'utf8').split(' ')[0] + ' 0');
  expect(beginTrial(packet, bytes)).toBeNull();
  expect(existsSync(packet)).toBe(false);
  expect(existsSync(marker)).toBe(false);
});
