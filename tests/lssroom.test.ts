import { roomRulesFor, SYSTEMLESS } from '../src/systems';
import { roomRules } from '../src/systems/dnd5e/roomRules';
import { RoomActivity } from '../src/main/lssActivity';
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
    const list = updateRoster(roomRules, [], 'roster', roster);
    const data = { characterId:'c1', freshness:'current', snapshot:{ hp:{current:0,max:10}, ac:15 } };
    const next = updateRoster(roomRules, list, 'character', data);
    expect(next[0]).toMatchObject({ current:0, ac:15 });
    expect(updateRoster(roomRules, next,'character',{...data, freshness:'stale',snapshot:{}})[0]?.ac).toBeUndefined();
    expect(updateRoster(roomRules, next,'roster',{ characters:[] })).toEqual([]);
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
    room.select(profile, 'A', roomRules);
    room.act('connect');
    const callback = () => back+'code=test&state='+new URL(open.mock.calls.at(-1)![0]).searchParams.get('state');
    const first = callback();
    room.select(profile, 'B', roomRules);
    expect(room.receive(first)).toBe(false);
    room.act('connect');
    expect(room.receive(callback())).toBe(true);
    expect(room.receive(callback())).toBe(false);
    await vi.waitFor(() => expect(room.view.status).toBe('live'));
    expect(JSON.parse(request.mock.calls[2]![1].body)).toMatchObject({ refresh_token:'refresh1',refresh_id:expect.any(String) });
    expect(JSON.stringify(room.view)).not.toContain('secret');
    expect(room.view.code).toBe('invite');
    room.select(profile, 'A', roomRules);
    expect(room.view.members).toEqual([]);
    room.select(profile, 'B', roomRules);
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
    reopened.select(profile, 'B', roomRules);
    await vi.waitFor(() => expect(reopened.view.status).toBe('live'));
    reopened.act('disconnect');
    reopened.select(null);
    reopened.select(profile, 'B', roomRules);
    expect(reopened.view.status).toBe('idle');
  });
});

it('records command results in the GM session only and resets the journal on disconnect', async () => {
  profile = mkdtempSync(join(tmpdir(), 'sg-room-'));
  const room = new LssRoom(() => {});
  const hero = { characterId:'c1', freshness:'current', actions:['health.damage'], snapshot:{ hp:{current:12,max:15} } };
  const token = { access_token:'secret1', refresh_token:'refresh1', expires_in:900, room_id:'R', room_code:'invite', scope:'room:read room:command' };
  const stream = () => new Response(new ReadableStream({ start(c) {
    for (const [kind, data] of [['roster', roster], ['character', hero]])
      c.enqueue(new TextEncoder().encode('event: '+kind+'\ndata: '+JSON.stringify(data)+'\n\n'));
  }}));
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(token)).mockResolvedValueOnce(stream())
    .mockResolvedValueOnce(new Response(null, { status: 403 })));
  room.select(profile, 'A', roomRules);
  room.act('connect');
  room.receive(back+'code=test&state='+new URL(open.mock.calls.at(-1)![0]).searchParams.get('state'));
  await vi.waitFor(() => expect(room.view.members[0]?.current).toBe(12));
  room.act('enableHealth');
  const at = room.activity.roster[0]?.received;
  expect(at).toEqual(expect.any(Number));
  expect(await room.health('c1', -3, () => true)).toBe('rejected');
  expect(room.activity.events[0]).toMatchObject({ kind: 'command', name: 'Мира', command: -3, result: 'rejected' });
  expect(room.activity.roster[0]?.received).toBe(at);
  expect(room.view.activity).toBeUndefined();
  expect(JSON.stringify(room.activity)).not.toContain('secret');
  room.act('disconnect');
  expect(room.activity).toEqual({ events: [], roster: [] });
});

it('keeps the last current snapshot time through reconnects and records transitions once', () => {
  const log = new RoomActivity();
  const hero = { id: 'm', name: 'Мира', freshness: 'current' as const };
  log.update([hero], undefined, 1);
  log.status('live', 2);
  expect(log.view.roster[0]?.received).toBeUndefined();
  log.update([hero], 'm', 3);
  log.update([hero], undefined, 4);
  log.status('retry', 5);
  log.status('retry', 6);
  log.status('connecting', 7);
  log.update([{ ...hero, freshness: 'missing' }], undefined, 8);
  log.status('live', 9);
  log.update([{ ...hero, freshness: 'stale' }], 'm', 10);
  log.update([{ ...hero, freshness: 'stale' }], 'm', 11);
  expect(log.view.roster[0]?.received).toBe(3);
  log.update([hero], 'm', 12);
  expect(log.view.roster[0]?.received).toBe(12);
  log.update([], undefined, 13);
  log.update([hero], undefined, 14);
  expect(log.view.events.map(e => e.kind)).toEqual(['joined','left','fresh','stale','restored','interrupted','online']);
  for (let i = 0; i < 105; i++) log.command(hero, 1, 'saved', i);
  expect(log.view.events).toHaveLength(100);
  expect(log.view.events.at(-1)?.at).toBe(5);
});

it('records the resource name without retaining identifiers or unrelated input fields', () => {
  const log = new RoomActivity();
  const [hero] = updateRoster(roomRules, updateRoster(roomRules, [], 'roster', roster), 'character', {
    characterId:'c1', freshness:'current', snapshot:{ resources:[{ id:'hidden-id', name:'Удача', current:2 }] },
  });
  const action = { type:'resource.current.adjust' as const, resourceId:'hidden-id', delta:-1 as const, privateData:'ignore' };
  log.command(hero!, action, 'unknown', 123);
  expect(log.view.events[0]).toEqual({
    kind:'command', member:'c1', at:123, name:'Мира', result:'unknown',
    command:{ type:'resource.current.adjust', resource:'Удача', delta:-1 },
  });
});

it.each([
  ['connect', 'room:read room:command', false, false],
  ['connectCommands', 'room:read room:command', true, false],
  ['connectCommands', 'room:read', false, true],
] as const)('requests the selected room mode via %s and respects the returned scope %s', async (action, scope, write, commandError) => {
  profile = mkdtempSync(join(tmpdir(), 'sg-room-'));
  const room = new LssRoom(() => {});
  const token = { access_token:'a', refresh_token:'b', expires_in:900, room_id:'R', room_code:'invite', scope };
  const stream = new Response(new ReadableStream({ start(c) {
    c.enqueue(new TextEncoder().encode('event: roster\ndata: '+JSON.stringify(roster)+'\n\n'));
  }}));
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(token)).mockResolvedValueOnce(stream));
  room.select(profile, 'A', roomRules);
  open.mockClear();
  room.act(action);
  const params = new URL(open.mock.calls[0]![0]).searchParams;
  expect(params.get('scope')).toBe(action === 'connect' ? 'room:read' : 'room:read room:command');
  room.act('connectCommands');
  expect(open).toHaveBeenCalledOnce();
  room.receive(back+'code=test&state='+params.get('state'));
  await vi.waitFor(() => expect(room.view.status).toBe('live'));
  expect(room.view).toMatchObject({ write, commandError });
  room.act('disconnect');
});

it('waits for the exact LSS permission, rejects duplicate input and posts a cold command once', async () => {
  profile = mkdtempSync(join(tmpdir(), 'sg-room-'));
  let push!: (actions: string[]) => void;
  let wake!: (success: boolean) => void;
  let permitted!: () => boolean;
  const room = new LssRoom(() => {}, undefined, (_id, check) => {
    permitted = check;
    return new Promise(resolve => { wake = resolve; });
  });
  const stream = new Response(new ReadableStream({ start(c) {
    const emit = (kind: string, value: unknown) =>
      c.enqueue(new TextEncoder().encode('event: '+kind+'\ndata: '+JSON.stringify(value)+'\n\n'));
    emit('roster', roster);
    push = actions => emit('character', { characterId:'c1', freshness:'current', actions, snapshot:{hp:{current:12,max:15}} });
    push([]);
  }}));
  const token = { access_token:'a', refresh_token:'b', expires_in:900, room_id:'R', room_code:'invite', scope:'room:read room:command' };
  const request = vi.fn().mockResolvedValueOnce(Response.json(token)).mockResolvedValueOnce(stream)
    .mockImplementation(async (_url, init) => {
      const { requestId, action } = JSON.parse(init.body);
      expect(action).toEqual({ type:'health.damage', amount:3 });
      return Response.json({requestId, characterId:'c1', phase:'unchanged'});
    });
  vi.stubGlobal('fetch',request);
  room.select(profile, 'A', roomRules);
  room.act('connectCommands');
  room.receive(back+'code=test&state='+new URL(open.mock.calls.at(-1)![0]).searchParams.get('state'));
  await vi.waitFor(() => expect(room.view.members[0]?.current).toBe(12));
  const hit = room.health('c1', -3, () => true);
  expect(room.view.pending).toEqual(['c1']);
  expect(await room.health('c1', -3, () => true)).toBe('unavailable');
  push(['health.heal']);
  await vi.waitFor(() => expect(room.view.members[0]?.heal).toBe(true));
  expect(permitted()).toBe(false);
  expect(request).toHaveBeenCalledTimes(2);
  push(['health.damage']);
  await vi.waitFor(() => expect(permitted()).toBe(true));
  wake(true);
  expect(await hit).toBe('unchanged');
  expect(room.view.pending).toEqual([]);
  let linked = true;
  const stale = room.health('c1', -3, () => linked);
  linked = false;
  wake(true);
  expect(await stale).toBe('unavailable');
  const timeout = room.health('c1', -3, () => true);
  wake(false);
  expect(await timeout).toBe('unavailable');
  expect(request).toHaveBeenCalledTimes(3);
  room.act('disconnect');
});

it('only enables LSS for systems with a registered sheet interpreter', () => {
  for (const edition of ['dnd5e-2014', 'dnd5e-2024']) {
    expect(roomRulesFor(edition)).toBe(roomRules);
    expect(roomRulesFor(edition)?.snapshot({ hp: { current: 0, deathSuccesses: 1, deathFails: 2 } }))
      .toMatchObject({ current: 0, deathSaves: { success: 1, failure: 2 } });
  }
  expect(roomRulesFor(SYSTEMLESS)).toBeUndefined();
  expect(roomRulesFor('unknown')).toBeUndefined();
  const room = new LssRoom(() => {});
  room.select('/tmp', 'Legacy');
  expect(room.view.adventure).toBeUndefined();
});

it('lets the system interpret only the snapshot while LSS owns freshness and grants', () => {
  const snapshot = vi.fn(() => ({ ac: 99 }));
  const rules = { ...roomRules, snapshot };
  const party = updateRoster(rules, [], 'roster', roster);
  const next = updateRoster(rules, party, 'character', {
    characterId: 'c1', snapshot: { ac: 10, hp: { current: 19 } }, freshness: 'stale', actions: ['health.heal'],
  });
  expect(snapshot).toHaveBeenCalledOnce();
  expect(next[0]).toMatchObject({ id: 'c1', freshness: 'stale', ac: 99, heal: true, damage: false });
  expect(next[0]?.current).toBeUndefined();
  expect(updateRoster(rules, next, 'character', { characterId: 'c1', freshness: 'missing' })[0]?.ac).toBeUndefined();
  expect(snapshot).toHaveBeenCalledOnce();
});
