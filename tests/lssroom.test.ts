import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { authorize, events, parseReturn, redirect, updateRoster } from '../src/main/lssProtocol';
import { LssRoom } from '../src/main/lssRoom';

let profile = '';
const open = vi.fn(async (_url: string) => {});
vi.mock('electron', () => ({
  app: { getPath: () => profile },
  shell: { openExternal: (url: string) => open(url) },
  safeStorage: {
    isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString: (s: string) => Buffer.from(s), decryptString: (s: Buffer) => s.toString(),
  },
}));
afterEach(() => {
  vi.unstubAllGlobals();
  if (profile) rmSync(profile, { recursive: true, force: true });
  profile = '';
});

const back = 'scrying-glass://oauth/lss?';
const roster = { characters: [{ name: 'Мира', characterId: 'c1' }] };

describe('LSS Character API', () => {
  it('uses a fresh verifier, the registered HTTPS callback and only read access', () => {
    const a = authorize('ext', 'Лес', 'old');
    const q = new URL(a.url).searchParams;
    expect(q.get('scope')).toBe('room:read');
    expect(q.get('redirect_uri')).toBe(redirect);
    expect(q.get('room_id')).toBe('old');
    expect(q.get('code_challenge')).toBe(createHash('sha256').update(a.verifier).digest('base64url'));
    expect(a.url).not.toContain(a.verifier);
    expect(authorize('ext', 'Лес').state).not.toBe(a.state);
  });

  it('rejects wrong routes, conflicting fields and foreign state', () => {
    for (const raw of ['scrying-glass://bad/lss?state=a&code=b', back+'state=x&code=b',
      back+'state=a&code=b&error=access_denied', back+'state=a&code=b&code=c', back+'state=a&code=']) {
      expect(parseReturn(raw, 'a')).toBeUndefined();
    }
    expect(parseReturn(back+'state=a&error=access_denied', 'a')).toEqual({ denied: true });
  });

  it('reads split UTF-8, CRLF and multiple events, dropping non-character data', async () => {
    const bytes = new TextEncoder().encode('event: roster\r\ndata: '+JSON.stringify(roster)+'\r\n\r\nevent: roll\ndata: {}\n\nevent: heartbeat\ndata: {}\n\n');
    const stream = new ReadableStream<Uint8Array>({ start(c) {
      for (const b of bytes) c.enqueue(Uint8Array.of(b));
      c.close();
    }});
    const result = [];
    for await (const event of events(stream)) result.push(event);
    expect(result).toEqual([{kind:'roster',data:roster},{kind:'heartbeat',data:null}]);
  });

  it('replaces snapshots, keeps zero HP and removes departed characters', () => {
    const list = updateRoster([], 'roster', roster);
    const data = { characterId:'c1', freshness:'current', snapshot:{ hp:{current:0,max:10}, ac:15 } };
    const next = updateRoster(list, 'character', data);
    expect(next[0]).toMatchObject({ current:0, ac:15 });
    expect(updateRoster(next,'character',{...data, freshness:'stale',snapshot:{}})[0]?.ac).toBeUndefined();
    expect(updateRoster(next,'roster',{ characters:[] })).toEqual([]);
  });

  it('isolates adventures, consumes the code once and restores a rotated session after a 401', async () => {
    profile = mkdtempSync(join(tmpdir(), 'sg-room-'));
    const notify = vi.fn();
    const room = new LssRoom(notify);
    const token = { access_token:'secret1', refresh_token:'refresh1', expires_in:900, room_id:'R', room_code:'invite' };
    const stream = () => new Response(new ReadableStream({ start(c) {
      c.enqueue(new TextEncoder().encode('event: roster\ndata: '+JSON.stringify(roster)+'\n\n'));
    }}));
    const request = vi.fn().mockResolvedValueOnce(Response.json(token)).mockResolvedValueOnce(new Response(null,{status:401}))
      .mockResolvedValueOnce(Response.json({access_token:'secret2',refresh_token:'refresh2',expires_in:900}))
      .mockResolvedValueOnce(stream()).mockResolvedValueOnce(stream());
    vi.stubGlobal('fetch',request);
    room.select(profile,'A');
    room.act('connect');
    const callback = () => back+'code=test&state='+new URL(open.mock.calls.at(-1)![0]).searchParams.get('state');
    const first = callback();
    room.select(profile,'B');
    expect(room.receive(first)).toBe(false);
    room.act('connect');
    expect(room.receive(callback())).toBe(true);
    expect(room.receive(callback())).toBe(false);
    await vi.waitFor(() => expect(room.view.status).toBe('live'));
    expect(JSON.parse(request.mock.calls[2]![1].body)).toMatchObject({ refresh_token:'refresh1',refresh_id:expect.any(String) });
    expect(JSON.stringify(room.view)).not.toContain('secret');
    expect(room.view.code).toBe('invite');
    room.select(profile,'A');
    expect(room.view.members).toEqual([]);
    room.select(profile,'B');
    await vi.waitFor(() => expect(room.view.status).toBe('live'));
    expect(request.mock.calls[4]![1].headers.Authorization).toBe('Bearer secret2');
    const live = room.view;
    notify.mockClear();
    room.shutdown();
    expect(notify).not.toHaveBeenCalled();
    expect(room.view).toBe(live);
    expect(request.mock.calls[4]![1].signal.aborted).toBe(true);

    request.mockResolvedValueOnce(stream());
    const reopened = new LssRoom(notify);
    reopened.select(profile, 'B');
    await vi.waitFor(() => expect(reopened.view.status).toBe('live'));
    reopened.act('disconnect');
    reopened.select(null);
    reopened.select(profile,'B');
    expect(reopened.view.status).toBe('idle');
  });
});
