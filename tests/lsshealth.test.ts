import { roomRules } from '../src/systems/dnd5e/roomRules';
import { coldSheet, conditionNotice, trackerHealth, trackerPanel } from '../src/systems/dnd5e/lssRoom';
import { afterEach, expect, it, vi } from 'vitest';
import { allowedHealth, combatAction, healthTargets, sendHealth, syncHealth } from '../src/main/lssHealth';
import { authorize, updateRoster } from '../src/main/lssProtocol';
import type { RoomMember } from '../src/shared/lssRoom';
import type { Combatant, InitiativeState } from '../src/modules/initiative/types';

const version = '2026-12-01T10:00:00Z';
const member: RoomMember = { id:'m', name:'Hero', current:23, max:23, temp:3, damage:true, heal:true, freshness:'current', version };
const c = { id:'hero', side:'party', card:{scope:'vault',id:'linked'}, hp:20, maxHp:23 } as Combatant;
const request = {rules: roomRules, room:'r', member:'m', signal:new AbortController().signal, token:async ()=>'fake', current:()=>member};
afterEach(() => vi.unstubAllGlobals());

it('requests command scope only on explicit upgrade and keeps the existing room', () => {
  const params = new URL(authorize('game','test','r',true).url).searchParams;
  expect(params.get('scope')).toBe('room:read room:command');
  expect(params.get('room_id')).toBe('r');
  expect(new URL(authorize('game','test').url).searchParams.get('scope')).toBe('room:read');
});

it('matches only unique party members in the current fight and never resets an encounter', () => {
  const enemy = {...c, id:'other',side:'enemy' as const};
  const targets = healthTargets([c,enemy], ()=>'m');
  expect(targets).toEqual({hero:'m'});
  expect(healthTargets([c,{...c,id:'second'}], ()=>'m')).toEqual({});
  const state = { combatants:[c,enemy], encounters:[{combatants:[c]}], round:3, turn:'hero' } as InitiativeState;
  const next = syncHealth(state,targets,[member]);
  expect(next.combatants[0]?.hp).toBe(23);
  expect(next.combatants[1]).toBe(enemy);
  expect(next.encounters).toBe(state.encounters);
  expect(syncHealth(next,targets,[member])).toBe(next);
  expect(syncHealth(next,targets,[{...member,current:1,freshness:'stale'}])).toBe(next);
  expect(syncHealth(next,targets,[{...member,current:0}]).combatants[0]?.hp).toBe(0);
});

it('honours per-sheet actions, even when HP are zero', () => {
  const m = updateRoster(roomRules, [member], 'character', {characterId:'m',actions:['health.heal'],snapshotVersion:version,
    freshness:'current',snapshot:{hp:{current:0,max:20}}})[0];
  expect(allowedHealth(m,1)).toBe(true);
  for (const n of [-1,0,1.5,Infinity]) expect(allowedHealth(m,n)).toBe(false);
  expect(allowedHealth({...member,freshness:'missing'},1)).toBe(false);
});

it.each([[-1,'health.damage'],[7,'health.heal']] as const)('sends %i as one command and checks the absolute snapshot',async (amount,type)=>{
  const post=vi.fn(async (url:string, init:RequestInit) => {
    expect(url).toMatch(/rooms\/r\/characters\/m\/commands$/);
    const {action,requestId}=JSON.parse(String(init.body));
    expect(action).toEqual({type,amount:Math.abs(amount)});
    return Response.json({requestId,characterId:'m',phase:'saved',serverVersion:version});
  });
  vi.stubGlobal('fetch',post);
  expect(await sendHealth({...request,amount})).toBe('saved');
  expect(post).toHaveBeenCalledTimes(1);
});

it('only checks the original receipt after losing the POST response',async()=>{
  let id='';
  const fetcher=vi.fn(async (url:string,init:RequestInit)=>{
    if (init.method==='POST') { id=JSON.parse(String(init.body)).requestId; throw new Error('lost'); }
    expect(url.endsWith('/commands/'+id)).toBe(true);
    return Response.json({requestId:id,characterId:'m',phase:'rejected',code:'unavailable'});
  });
  vi.stubGlobal('fetch',fetcher);
  expect(await sendHealth({...request,amount:-1})).toBe('unavailable');
  expect(fetcher.mock.calls.map(([,init])=>init.method)).toEqual(['POST','GET']);
});

const sheet = updateRoster(roomRules, [member], 'character', {
  characterId: 'm', freshness: 'current', snapshotVersion: version,
  actions: ['hp.temp.set', 'condition.add', 'condition.remove', 'exhaustion.adjust',
    'resource.current.adjust', 'resource.current.reset', 'dice.roll'],
  snapshot: {
    hp: { current: 21, max: 23, temp: 4 }, exhaustion: 0,
    statuses: [{ kind: 'condition', id: 'prone', locked: true }, { kind: 'condition', id: 'blinded' },
      { kind: 'effect', id: 'charmed' }],
    resources: [{ id: 'a', name: 'A', current: 1, max: 2 }, { id: 'b', name: 'B', current: 0, max: null }],
  },
})[0]!;

it('uses condition codes and honours sheet locks without confusing effects and conditions', () => {
  expect(combatAction(roomRules, sheet, { type: 'condition.remove', condition: 'prone' })).toBeUndefined();
  expect(combatAction(roomRules, sheet, { type: 'condition.add', condition: 'blinded' })).toBeUndefined();
  expect(combatAction(roomRules, sheet, { type: 'condition.remove', condition: 'blinded' })).toBeDefined();
  expect(combatAction(roomRules, sheet, { type: 'condition.add', condition: 'charmed' })).toBeDefined();
});

it('bounds exhaustion and only permits known resources with a maximum for reset', () => {
  expect(combatAction(roomRules, sheet, { type: 'exhaustion.adjust', delta: -1 })).toBeUndefined();
  expect(combatAction(roomRules, sheet, { type: 'exhaustion.adjust', delta: 1 })).toBeDefined();
  expect(combatAction(roomRules, sheet, { type: 'resource.current.adjust', resourceId: 'other', delta: 1 })).toBeUndefined();
  expect(combatAction(roomRules, sheet, { type: 'resource.current.adjust', resourceId: 'b', delta: 1 })).toBeDefined();
  expect(combatAction(roomRules, sheet, { type: 'resource.current.reset', resourceId: 'b' })).toBeUndefined();
  expect(combatAction(roomRules, sheet, { type: 'resource.current.reset', resourceId: 'a' })).toBeDefined();
});

it('rejects stale, unsupported or forged commands even if the sheet supports dice', () => {
  const cmd = { type: 'hp.temp.set', amount: 4 } as const;
  expect(combatAction(roomRules, { ...sheet, freshness: 'stale' }, cmd)).toBeUndefined();
  expect(combatAction(roomRules, { ...sheet, actions: [] }, cmd)).toBeUndefined();
  expect(combatAction(roomRules, sheet, { type: 'dice.roll' } as never)).toBeUndefined();
  for (const amount of [-1, 0.1, Infinity]) expect(combatAction(roomRules, sheet, { ...cmd, amount })).toBeUndefined();
});

it('sends zero as an absolute temporary HP replacement, stripping unexpected fields', async () => {
  const post = vi.fn(async (_url: string, init: RequestInit) => {
    const { requestId } = JSON.parse(String(init.body));
    return Response.json({ requestId, characterId: 'm', phase: 'saved', serverVersion: version });
  });
  vi.stubGlobal('fetch', post);
  const amount = { type: 'hp.temp.set', amount: 0, extra: true } as const;
  expect(await sendHealth({ ...request, current: () => sheet, amount })).toBe('saved');
  expect(post).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(post.mock.calls[0]![1].body)).action).toEqual({ type: 'hp.temp.set', amount: 0 });
});

it('distinguishes HP updates from a locked sheet, including commands sent by a phone', () => {
  const room = { status: 'live' as const, members: [member] };
  const waiting = { ...room, pending: [member.id] };
  for (const freshness of ['stale', 'missing'] as const) {
    const interim = { ...member, freshness, damage: false, heal: false };
    expect(trackerHealth(room, interim, 'pending')).toEqual({ busy: true, ready: false, status: 'pending' });
    expect(trackerHealth(waiting, interim).status).toBe('pending');
    expect(trackerHealth(room, interim).status).toBe('updating');
    expect(trackerHealth(room, interim, 'delayed').status).toBe('delayed');
    expect(trackerHealth(room, interim, 'rejected').status).toBe('rejected');
  }
  expect(trackerHealth(waiting, member, 'saved').status).toBe('pending');
  expect(trackerHealth(room, member, 'saved')).toEqual({ busy: false, ready: true, status: 'saved' });
  const starting = { ...room, sheetWindows: [{ id: member.id, hidden: true, phase: 'starting' as const }] };
  expect(trackerHealth(starting, { ...member, damage: false, heal: false }).status).toBe('connecting');
  expect(trackerHealth(starting, member).ready).toBe(true);
  expect(trackerHealth(room, { ...member, damage: false, heal: false }).status).toBe('unavailable');
  expect(trackerHealth({ ...room, status: 'retry' }, undefined).status).toBe('retry');
  expect(trackerHealth(room, member, 'unavailable').status).toBe('unavailable');
});

it('reports a shared LSS refresh once while the condition editor waits for the sheet', () => {
  const links = { hero: member.id };
  const room = { status: 'live' as const, conditionTargets: links, targets: links, members: [member] };
  for (const freshness of ['stale', 'missing'] as const) {
    const interim = { ...member, freshness };
    const refreshing = { ...room, members: [interim] };
    const waiting = { ...refreshing, pending: [member.id] };
    expect(conditionNotice(waiting, 'hero', false)).toBeUndefined();
    expect(conditionNotice(waiting, 'hero', false, 'pending')).toBeUndefined();
    expect(trackerHealth(waiting, interim).status).toBe('pending');
    expect(conditionNotice(refreshing, 'hero', false, 'saved')).toBeUndefined();
    expect(trackerHealth(refreshing, interim).status).toBe('updating');
    expect(conditionNotice({ ...refreshing, targets: {} }, 'hero', false)).toBe('updating');
  }
  expect(conditionNotice(room, 'hero', true, 'saved')).toBeUndefined();
  expect(conditionNotice(room, 'hero', true, 'rejected')).toBe('rejected');
  expect(conditionNotice(room, 'hero', false)).toBe('reading');
  const failed = { ...room, status: 'failed' as const, members: [] };
  expect(conditionNotice(failed, 'hero', false)).toBeUndefined();
  expect(trackerHealth(failed, undefined).status).toBe('unavailable');
  expect(conditionNotice({ ...failed, targets: {} }, 'hero', false)).toBe('locked');
  expect(conditionNotice({ ...failed, targets: {}, status: 'retry' }, 'hero', false)).toBe('retry');
});

it('reports damage only for the confirmed version, never for a later snapshot', async () => {
  const onDamage = vi.fn();
  const after = { ...member, current: 0, temp: 0 };
  const current = vi.fn().mockReturnValueOnce(member).mockReturnValue(after);
  vi.stubGlobal('fetch', vi.fn(async (_url, init) => Response.json({
    requestId: JSON.parse(init.body).requestId, characterId: member.id, phase: 'saved', serverVersion: version,
  })));
  await sendHealth({ ...request, amount: -50, current, onDamage });
  expect(onDamage).toHaveBeenCalledWith(member, after, 50);
  current.mockReturnValueOnce(member).mockReturnValue({ ...after, version: '2026-12-01T10:00:01Z' });
  await sendHealth({ ...request, amount: -50, current, onDamage });
  expect(onDamage).toHaveBeenCalledTimes(1);
});

it('records a confirmed hit at zero even if there were no HP left to subtract', async () => {
  const onDamage = vi.fn();
  const down = { ...member, current: 0, temp: 0 };
  vi.stubGlobal('fetch', vi.fn(async (_url, init) => Response.json({
    requestId: JSON.parse(init.body).requestId, characterId: member.id, phase: 'unchanged',
  })));
  await sendHealth({ ...request, current: () => down, amount: -5, onDamage });
  expect(onDamage).toHaveBeenCalledWith(down, down, 5);
  await sendHealth({ ...request, amount: -5, onDamage });
  expect(onDamage).toHaveBeenCalledTimes(1);
});

it('separates local HP from a read-only room preview and never enables commands by condition link alone', () => {
  const hero = { ...member, actions: ['hp.temp.set'] };
  const room = { status: 'live' as const, members: [hero], conditionTargets: { hero: hero.id } };
  expect(trackerPanel(room, 'other')).toBeUndefined();
  for (const view of [room, { ...room, write: true }, { ...room, write: false, targets: room.conditionTargets }]) {
    expect(trackerPanel(view, 'hero')).toMatchObject({
      current: true, allowed: [], member: { current: 23, heal: false, damage: false, actions: [] },
    });
  }
});

it('keeps combat commands scoped to the current snapshot and individual grants', () => {
  const hero = { ...member, damage: false, actions: ['hp.temp.set'] };
  const room = { status: 'live' as const, members: [hero], targets: { hero: hero.id }, write: true };
  expect(trackerPanel(room, 'hero')).toMatchObject({
    allowed: ['heal', 'temp'], member: { heal: true, damage: false, actions: ['hp.temp.set'] },
  });
  for (const view of [{ ...room, status: 'retry' as const }, { ...room, members: [{ ...hero, freshness: 'stale' as const }] }]) {
    expect(trackerPanel(view, 'hero')).toMatchObject({
      current: false, allowed: [], member: { heal: false, damage: false, actions: [] },
    });
  }
  expect(trackerPanel({ ...room, members: [{ ...hero, max: undefined }] }, 'hero')).toMatchObject({
    allowed: ['temp'], member: { heal: false, actions: ['hp.temp.set'] },
  });
});

it('offers on-demand HP only for a sleeping, eligible sheet without claiming permissions', () => {
  const asleep = { ...member, damage:false, heal:false };
  const room = { status:'live' as const, write:true, autoSheet:'smart' as const, members:[asleep], onDemand:[member.id], targets:{hero:member.id} };
  expect(coldSheet(room, asleep)).toBe(true);
  expect(trackerPanel(room,'hero')?.allowed).toEqual([]);
  expect(coldSheet({...room, write:false},asleep)).toBe(false);
  expect(coldSheet({...room, onDemand:[]},asleep)).toBe(false);
  expect(coldSheet({...room, status:'retry'},asleep)).toBe(false);
  expect(coldSheet(room,{...asleep,heal:true})).toBe(false);
  expect(coldSheet({...room, sheetWindows:[{id:member.id, hidden:true, phase:'loaded'}]},asleep)).toBe(false);
});

it('spends only a granted charge from the sheet spell, independently of slots and resources', () => {
  const cmd = { type: 'spell.charge.spend', spellId: 'mark' } as const;
  const hero = updateRoster(roomRules, [member], 'character', {
    characterId: member.id, freshness: 'current', actions: [cmd.type],
    snapshot: {
      spellSlots: [{ amount: 3, filled: 0 }],
      preparedSpells: [{ level: 1, name: 'Метка охотника' }],
      resources: [{ id: 'counter', name: 'Метка охотника', current: 2 }],
      catalog: { spells: [
        { id: 'mark', catalogId: 'catalog', name: 'Метка охотника', charge: { current: 2, max: 2 } },
        { id: 'empty', name: 'Empty', charge: { current: 0, max: 1 } },
        { id: 'ordinary', name: 'Ordinary' },
      ] },
    },
  })[0]!;
  const panel = trackerPanel({ status: 'live', members: [hero], targets: { hero: member.id }, write: true }, 'hero');
  expect(panel?.allowed).toEqual(['charge']);
  expect(panel?.member.details?.charges).toHaveLength(2);
  expect(combatAction(roomRules, hero, cmd)).toEqual(cmd);
  for (const spellId of ['catalog', 'counter', 'empty', 'ordinary'])
    expect(combatAction(roomRules, hero, { ...cmd, spellId })).toBeUndefined();
  expect(combatAction(roomRules, { ...hero, freshness: 'stale' }, cmd)).toBeUndefined();
  expect(combatAction(roomRules, { ...hero, actions: [] }, cmd)).toBeUndefined();
});
