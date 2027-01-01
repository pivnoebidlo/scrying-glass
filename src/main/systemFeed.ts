import { existsSync, readFileSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { SystemUpdateAction, SystemUpdateStatus } from '../shared/updates';
import { checkUpdate, readPacket, systemBuild, updateLimit } from './systemUpdate';

export const packetPath = (profile: string) => join(profile, 'system-update.sgmodule');
export const disableUpdate = (file: string) => renameSync(file, file + '.' + randomUUID() + '.disabled');
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

// A new release must get as far as mounting the control window. Never
// quarantine another running instance's trial or a replacement packet.
export function beginTrial(file: string, bytes: Buffer) {
  const marker = file + '.starting';
  const id = hash(bytes);
  if (existsSync(marker)) {
    const [previous, pid] = readFileSync(marker, 'utf8').split(' ');
    if (previous === id) {
      let alive = false;
      if (pid && /^[1-9]\d{0,9}$/.test(pid)) {
        try { process.kill(Number(pid), 0); alive = true; } catch { /* exited */ }
      }
      if (alive) return null;
      disableUpdate(file);
      rmSync(marker, { force: true });
      return null;
    }
  }
  const value = id + ' ' + process.pid;
  writeFileSync(marker, value);
  return () => {
    try {
      if (existsSync(marker) && readFileSync(marker, 'utf8') === value) rmSync(marker, { force: true });
    } catch (error) { console.warn('Cannot clear system trial marker', error); }
  };
}

async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error' });
  if (response.status === 204) return null;
  if (response.status !== 200 || !response.body) throw Error('Unavailable system feed');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    size += value.byteLength;
    if (size > updateLimit) {
      await reader.cancel();
      throw Error('System update too large');
    }
    chunks.push(value);
  }
}

export function systemFeed(root: string, host: string, key: string, profile: string,
  source: string, offline: () => boolean, recovered: boolean) {
  const file = packetPath(profile);
  let candidate: Buffer | null = null;
  let restart = false;
  let busy = false;
  function validate(bytes: Buffer) {
    const next = checkUpdate(root, host, key, bytes);
    if (existsSync(file)) {
      const current = checkUpdate(root, host, key, readPacket(file));
      if (current.family !== next.family) throw Error('Other system already installed');
      if (current.release >= next.release) return;
    }
    return { family: next.family, release: next.release };
  }
  return async (action: SystemUpdateAction): Promise<SystemUpdateStatus> => {
    if (busy) throw Error('System update in progress');
    busy = true;
    try {
      if (action === 'check') {
        candidate = null;
        if (!offline()) {
          const bytes = await download(source + '/api/v1/system-updates/' + systemBuild(root));
          if (bytes && !offline() && validate(bytes)) candidate = bytes;
        }
      } else if (action === 'install') {
        if (offline() || !candidate || !validate(candidate)) throw Error('No verified update');
        const temp = file + '.' + randomUUID();
        try {
          writeFileSync(temp, candidate, { flag: 'wx', mode: 0o600 });
          renameSync(temp, file);
        } finally { rmSync(temp, { force: true }); }
        restart = true;
        candidate = null;
      } else if (action === 'rollback') {
        disableUpdate(file);
        restart = true;
        candidate = null;
      }
      return { offline: offline(), installed: existsSync(file), restart, recovered,
        available: candidate && !offline() ? validate(candidate) : undefined };
    } finally { busy = false; }
  };
}
