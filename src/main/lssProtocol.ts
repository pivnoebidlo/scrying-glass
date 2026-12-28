import { readDetails } from './lssSnapshot';
import { createHash, randomBytes } from 'node:crypto';
import type { RoomMember } from '../shared/lssRoom';

export const clientId = 'app-fc2093e97a363416bbb8d23c';
export const redirect = 'https://lss.niktokro.me/lss/callback/';
export const api = 'https://api.longstoryshort.app';

export function authorize(ext: string, name: string, room?: string, write = false) {
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const url = new URL('https://longstoryshort.app/oauth/authorize/');
  url.search = new URLSearchParams({
    client_id: clientId, response_type: 'code', scope: write ? 'room:read room:command' : 'room:read', redirect_uri: redirect,
    ext_room_id: ext, room_name: name.slice(0, 100), state, code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  }).toString();
  if (room) url.searchParams.set('room_id', room);
  return { state, verifier, url: url.href, write };
}

export function parseReturn(raw: string, state: string) {
  if (!raw.startsWith('scrying-glass://oauth/lss?') || raw.includes('#')) return;
  const q = new URL(raw).searchParams;
  if (q.size !== 2 || q.get('state') !== state) return;
  if (q.get('error') === 'access_denied') return { denied: true } as const;
  const code = q.get('code');
  if (code?.trim()) return { denied: false, code } as const;
}

// SSE messages can straddle UTF-8 chunks. Only room state events are needed for the read-only view.
export async function* events(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      let split;
      while ((split = /\r?\n\r?\n/.exec(buffer))) {
        const lines = buffer.slice(0, split.index).split(/\r?\n/);
        buffer = buffer.slice(split.index + split[0].length);
        const kind = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        if (kind === 'roster' || kind === 'character') {
          const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5)).join('\n');
          yield { kind, data: JSON.parse(data) };
        } else if (kind === 'heartbeat') yield { kind, data: null };
      }
      if (buffer.length > 16 * 1024 * 1024) throw new Error('Oversized LSS event');
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : undefined;
export function updateRoster(members: RoomMember[], kind: string, data: any): RoomMember[] {
  if (kind === 'roster' && Array.isArray(data?.characters)) {
    const old = new Map(members.map(m => [m.id, m]));
    const next = new Map<string, RoomMember>();
    for (const c of data.characters) {
      if (typeof c?.characterId !== 'string' || typeof c.name !== 'string') continue;
      next.set(c.characterId, { freshness: 'missing', ...old.get(c.characterId), id: c.characterId, name: c.name });
    }
    return [...next.values()];
  }
  if (kind !== 'character') return members;
  const s = data?.snapshot;
  return members.map(m => {
    if (m.id !== data?.characterId) return m;
    const base = { name: m.name, id: m.id };
    if (!s || data.freshness === 'missing') return { ...base, freshness: 'missing' };
    const success = s.hp?.deathSuccesses;
    const failure = s.hp?.deathFails;
    const valid = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 3;
    return {
      ...(valid(success) && valid(failure) ? { deathSaves: { success, failure } } : {}),
      ...base, freshness: data.freshness === 'current' ? 'current' : 'stale',
      version: typeof data.snapshotVersion === 'string' ? data.snapshotVersion : undefined,
      actions: Array.isArray(data.actions) ? data.actions.filter((a: unknown) => typeof a === 'string') : [],
      damage: Array.isArray(data.actions) && data.actions.includes('health.damage'),
      heal: Array.isArray(data.actions) && data.actions.includes('health.heal'),
      current: number(s.hp?.current), max: number(s.hp?.max), temp: number(s.hp?.temp),
      ac: number(s.ac), level: number(s.level), details: readDetails(s),
    };
  });
}
