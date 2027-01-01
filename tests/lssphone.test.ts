import { template } from '../src/modules/handouts/templates';
import handouts from '../src/modules/handouts/main';
import { run } from './helpers';
import { setInspiration, syncInspiration, withInspiration } from '../src/modules/initiative/inspiration';
import { restSheets } from '../src/main/rest';
import { setTableCards } from '../src/modules/initiative/table';
import { changeConditions } from '../src/modules/initiative/conditions';
import { changeHealth, setHealthSource } from '../src/modules/initiative/health';
import { systemOf } from '../src/systems';
import { phoneCombat } from '../src/renderer/player/phoneCombat';
import { afterEach, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getCard, saveCard, setCardsVault } from '../src/main/cards';
import { allowPhoneLss, initPlayers, phoneRoomChanged, playerStatus, renewPlayer, setPlayersOn } from '../src/main/players';
import type { PlayerSource } from '../src/main/playerserver';
import { readDetails } from '../src/systems/dnd5e/roomRules';
import { blankCharacter } from '../src/systems/dnd5e/character';
import type { RoomMember, RoomView } from '../src/shared/lssRoom';
import type { AppState } from '../src/shared/types';

vi.mock('electron', () => ({ app: { getAppPath: () => process.cwd() }, BrowserWindow: { getAllWindows: () => [] } }));
vi.mock('../src/main/compendium', () => ({ entries: { listLibrary: () => [] }, builtinEntries: () => [{
  system: 'dnd5e-2024', lang: 'ru', entries: [
    { type: 'item', title: 'Щит', en: 'Shield', fields: { source: 'hidden-book' }, body: 'Броня' },
    { type: 'condition', title: 'Лежащий', en: 'Prone', fields: {}, body: 'On the ground' },
    { type: 'spell', title: 'Shield', fields: {}, body: 'Magic' },
  ],
}] }));
vi.mock('../src/main/syspacks', () => ({ packBooks: () => [] }));
let source: PlayerSource;
const refresh = vi.fn();
vi.mock('../src/main/playerserver', async importOriginal => {
  const { PlayerServer } = await importOriginal<typeof import('../src/main/playerserver')>();
  return { PlayerServer: class extends PlayerServer {
    constructor(s: PlayerSource, root: string) { super(s, root); source = s; }
    override listen() { return super.listen(0, '127.0.0.1'); }
    override refresh() { refresh(); super.refresh(); }
  } };
});

const system = 'dnd5e-2024';
const hero: RoomMember = {
  id: 'hidden-member-id', name: 'hero', current: 0, temp: 4, max: 22, ac: 16, freshness: 'current',
  actions: ['health.damage'], version: 'hidden-version',
  details: readDetails({
    attributes: { dex: { score: 18, modifier: 5 } }, saves: { dex: { modifier: 7 } },
    coins: { gp: 7, sp: 0 }, spellSlots: [{ level: 1, amount: 4, filled: 2 }], preparedSpells: [{ level: 1, name: 'Shield' }],
    statuses: [{ kind: 'condition', id: 'prone' }], exhaustion: 1,
    resources: [{ id: 'hidden-counter', name: 'Focus', current: 2, max: 3 }],
  }),
};
const room: RoomView = { status: 'live', adventure: 'Game', code: 'hidden-code', members: [hero,
  { ...hero, id: 'other', name: 'hidden-neighbour', current: 17 }] };
let root: string;
afterEach(async () => {
  setTableCards(() => null);
  setHealthSource(() => undefined);
  await setPlayersOn(false);
  await vi.runOnlyPendingTimersAsync();
  vi.useRealTimers();
  setCardsVault(null, null);
  rmSync(root, { recursive: true, force: true });
});

async function setup() {
  vi.useFakeTimers();
  root = mkdtempSync(join(tmpdir(), 'sg-phone-'));
  setCardsVault(root, null);
  const stats = blankCharacter();
  stats.spellcasting = { ability: 'int', spells: {}, slots: { 1: 2 } };
  const make = (name: string, roomCharacter?: string, roomPaused = false) => saveCard('vault', {
    id: '', name, system, kind: 'character', format: 1, lang: 'ru', tags: [], portraits: [],
    notes: 'hidden-notes', stats, roomCharacter, roomPaused,
  }, 'Game/party');
  const ref = make('Hero', hero.id);
  make('Local');
  make('Paused', 'other', true);
  const state = {
    adventures: { current: 'Game', list: ['Game'], systems: { Game: system } },
    vault: { systems: [], lang: 'ru' }, players: { used: {} },
    initiative: { combatants: [], round: 0, turn: null },
  } as unknown as AppState;
  const dispatch = vi.fn();
  const lssCommand = vi.fn<Parameters<typeof initPlayers>[0]['lssCommand']>(async () => 'saved');
  setTableCards(getCard);
  setHealthSource(ref => {
    const card = getCard(ref);
    return card ? systemOf(card.system).healthMax?.(card.stats) : undefined;
  });
  initPlayers({
    async rest(ref, request, valid) {
      const next = valid() && restSheets(state, [{ ref, request }]);
      if (!next) return false;
      Object.assign(state, next);
      return true;
    },
    async editSheet(ref, action, valid) {
      if (!valid()) return false;
      const next = 'name' in action ? changeConditions(state.initiative, { ref, edit: action })
        : changeHealth(state.initiative, { ref, action });
      if (next === state.initiative) return false;
      state.initiative = next;
      return true;
    },
    async revealNote(id, answer) {
      state.handouts = run(handouts, state.handouts, 'reveal', { id, answer });
      return !!state.handouts.reveal?.open;
    },
    file: join(root, 'links.json'), root, state: () => state, vaultRoot: () => root, puzzleOf: () => null,
    lssCommand, dispatch, notify: vi.fn(), roll: vi.fn(), thumbnail: vi.fn(), submitAdvancement: vi.fn(),
    receiveRelayDraft: vi.fn(), updatePuzzlePlay: vi.fn(), resolveInVault: vi.fn(),
  });
  const { party, port } = await setPlayersOn(true);
  const token = (name: string) => party.find(p => p.name === name)!.token;
  phoneRoomChanged(room);
  return { token, ref, dispatch, state, port, lssCommand };
}

it('follows the adventure theme on local sheets even without LSS', async () => {
  const { token, state } = await setup();
  state.vault.theme = 'gothic';
  expect(source.view(token('Local'))?.theme).toBe('gothic');
  state.adventures.themes = { Game: 'space' };
  expect(source.view(token('Local'))?.theme).toBe('space');
  expect(source.view(token('Hero'))?.theme).toBe('space');
});

it('sends the adventure sheet style to local and LSS characters without sharing the GM palette', async () => {
  const { token, state } = await setup();
  const theme = { paper: '#fffafa', ink: '#112233', trim: '#221100', glow: '#cc9933', accent: '#aa0033', font: 'serif' as const };
  state.vault.sheetThemes = [{ id: 'sun', title: 'Sun', theme }];
  const choice = { selected: 'addon:sun', custom: { ...theme, paper: '#ff00ff' } };
  state.adventures.sheetStyles = { Game: { [system]: choice } };
  for (const name of ['Local', 'Hero']) {
    const view = source.view(token(name))!;
    expect(view.sheetTheme).toEqual(theme);
    expect(view.pack).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain('#ff00ff');
  }
  expect(source.view(token('Hero'))?.lss?.details.slots).toMatchObject([{ filled: 2 }]);
  choice.selected = 'plain';
  expect(source.view(token('Hero'))?.sheetTheme).toBeUndefined();
  choice.selected = 'custom';
  expect(source.view(token('Local'))?.sheetTheme).toEqual(choice.custom);
  state.adventures.current = null;
  expect(source.view(token('Local'))?.sheetTheme).toBeUndefined();
});

it('projects only the linked player outside combat, without exposing room credentials or local GM data', async () => {
  const { token, ref } = await setup();
  const view = source.view(token('Hero'))!;
  expect(view.live).toBeNull();
  expect(view.lss).toMatchObject({
    stale: false, current: 0, temp: 4, stats: { ac: 16, hpMax: 22, abilities: { dex: 18 } },
    details: { saves: { dex: 7 }, modifiers: { dex: 5 }, slots: [{ filled: 2 }], conditions: [{ id: 'prone' }],
      resources: [{ name: 'Focus', current: 2 }], exhaustion: 1 },
  });
  expect(JSON.stringify(view)).not.toMatch(/hidden-|health\.damage/);
  expect(getCard(ref)?.stats).toMatchObject({ abilities: { dex: 10 } });
  expect(source.view(token('Local'))?.lss).toBeUndefined();
  expect(source.view(token('Paused'))?.lss).toBeUndefined();
  expect(source.view('bogus')).toBeNull();
});

it('refreshes for sheet events alone, retains stale data on retry and restores local controls on disconnect', async () => {
  const { token, dispatch, state } = await setup();
  const key = token('Hero');
  const use = { type: 'use', key: 'slot:1', used: 1 };
  await vi.advanceTimersByTimeAsync(120);
  refresh.mockClear();
  phoneRoomChanged({ ...room, members: [{ ...hero, current: 11 }] });
  await vi.advanceTimersByTimeAsync(120);
  expect(refresh).toHaveBeenCalledOnce();
  expect(source.view(key)?.lss?.current).toBe(11);
  phoneRoomChanged({ ...room, status: 'retry', members: [] });
  expect(source.view(key)?.lss).toMatchObject({ stale: true, current: 11 });
  expect(await source.act(key, use)).toBe(false);
  expect(await source.act(key, { type: 'reset', id: 'long' })).toBe(false);
  expect(dispatch).not.toHaveBeenCalled();
  phoneRoomChanged(room);
  expect(source.view(key)?.lss?.stale).toBe(false);
  state.adventures.current = 'Other';
  expect(source.view(key)?.lss).toBeUndefined();
  state.adventures.current = 'Game';
  phoneRoomChanged({ ...room, members: [] });
  expect(source.view(key)?.lss).toBeUndefined();
  phoneRoomChanged(room);
  phoneRoomChanged({ status: 'idle', members: [] });
  expect(source.view(key)?.lss).toBeUndefined();
  expect(await source.act(key, use)).toBe(true);
});

it('streams changes to the existing QR link over HTTP while keeping local combat information', async () => {
  const { token, ref, state, port } = await setup();
  state.initiative = {
    turn: 'pc', round: 3, combatants: [{ id: 'pc', card: ref, hp: 7, maxHp: 12, conditions: ['SG'] }],
  } as typeof state.initiative;
  const url = 'http://127.0.0.1:' + port + '/api/' + token('Hero') + '/events';
  const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
  expect(response.status).toBe(200);
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  async function next() {
    while (!buffer.includes('\n\n')) {
      const part = await reader.read();
      if (part.done) throw Error('stream ended');
      buffer += part.value;
    }
    const end = buffer.indexOf('\n\n');
    const data = JSON.parse(buffer.slice(6, end));
    buffer = buffer.slice(end + 2);
    return data;
  }
  try {
    expect(await next()).toMatchObject({ live: { turn: true, round: 3, hp: 7 }, lss: { current: 0 } });
    phoneRoomChanged({ ...room, members: [{ ...hero, current: 19 }] });
    await vi.advanceTimersByTimeAsync(120);
    expect(await next()).toMatchObject({ live: { turn: true, conditions: [] }, lss: { current: 19 } });
  } finally { await reader.cancel(); }
});

const writable = {
  ...room, write: true, members: [{ ...hero, damage: true, heal: true, actions: [
    'health.damage', 'health.heal', 'condition.add', 'condition.remove', 'resource.current.adjust',
    'exhaustion.adjust', 'hp.temp.set', 'dice.roll',
  ] }, ...room.members.slice(1)],
};

it('allows only a GM-enabled local link to send supported commands for its own character', async () => {
  const { token, port, lssCommand } = await setup();
  const key = token('Hero');
  const controls = () => source.view(key)?.lss?.controls;
  async function post(link: string, nonce: string, command: unknown) {
    const response = await fetch(`http://127.0.0.1:${port}/api/${link}/lss`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nonce, command, member: 'other' }),
    });
    expect(response.status).toBe(200);
    return (await response.json()).status;
  }
  allowPhoneLss(key, true);
  expect(controls()).toBeUndefined();
  phoneRoomChanged(writable);
  expect(controls()).toBeUndefined();
  expect(await post(key, 'invalid', -1)).toBe('unavailable');
  allowPhoneLss(key, true);
  const nonce = controls()!.nonce;
  expect(JSON.stringify(controls())).not.toMatch(/hidden-|dice.roll/);
  expect(await post(token('Local'), nonce, -1)).toBe('unavailable');
  expect(await post(token('Paused'), nonce, -1)).toBe('unavailable');
  expect(await post(key, nonce, { type: 'dice.roll' })).toBe('rejected');
  expect(await post(key, nonce, { type: 'resource.current.adjust', resourceId: 'hidden-counter', delta: 1 })).toBe('rejected');
  expect(lssCommand).not.toHaveBeenCalled();
  expect(await post(key, nonce, -1)).toBe('saved');
  expect(await post(key, nonce, -1)).toBe('unavailable');
  expect(lssCommand).toHaveBeenCalledTimes(1);
  expect(lssCommand).toHaveBeenCalledWith(hero.id, -1, expect.any(Function));
  const command = { type: 'resource.current.adjust', resourceId: '0', delta: -1 };
  expect(await post(key, controls()!.nonce, command)).toBe('saved');
  expect(lssCommand).toHaveBeenLastCalledWith(hero.id, { ...command, resourceId: 'hidden-counter' }, expect.any(Function));
  const current = controls()!.nonce;
  allowPhoneLss(key, false);
  expect(await post(key, current, 1)).toBe('unavailable');
  expect(controls()).toBeUndefined();
});

it('keeps the GM checkbox through sheet refreshes but only accepts fresh commands', async () => {
  const { token, lssCommand } = await setup();
  const key = token('Hero');
  const status = () => playerStatus().party.find(row => row.token === key)?.lss;
  const controls = () => source.view(key)?.lss?.controls;
  phoneRoomChanged(writable);
  allowPhoneLss(key, true);
  for (const freshness of ['stale', 'missing'] as const) {
    const request = { nonce: controls()!.nonce, command: 1 };
    lssCommand.mockImplementationOnce(async () => {
      phoneRoomChanged({ ...writable, members: [{ ...hero, freshness }] });
      return 'saved';
    });
    expect(await source.lss!(key, request)).toBe('saved');
    await vi.advanceTimersByTimeAsync(120);
    expect(status()).toBe('on');
    expect(controls()).toBeUndefined();
    expect(await source.lss!(key, request)).toBe('unavailable');
    phoneRoomChanged(writable);
    expect(status()).toBe('on');
    expect(controls()!.nonce).not.toBe(request.nonce);
    expect(await source.lss!(key, request)).toBe('unavailable');
  }
  expect(lssCommand).toHaveBeenCalledTimes(2);
  phoneRoomChanged({ ...writable, members: [] });
  phoneRoomChanged(writable);
  expect(status()).toBe('off');
});

it('blocks concurrent changes and revokes permission on a new link, disconnect or server shutdown', async () => {
  const { token, ref, lssCommand } = await setup();
  const key = token('Hero');
  phoneRoomChanged(writable);
  allowPhoneLss(key, true);
  const request = () => ({ nonce: source.view(key)!.lss!.controls!.nonce, command: 3 });
  const old = request();
  phoneRoomChanged({ ...writable, members: [{ ...writable.members[0]!, current: 12 }] });
  expect(await source.lss!(key, old)).toBe('unavailable');
  let finish!: () => void;
  lssCommand.mockImplementationOnce((_member, _command, valid) => new Promise(resolve => {
    finish = () => resolve(valid() ? 'saved' : 'unavailable');
  }));
  const pending = source.lss!(key, request());
  expect(await source.lss!(key, request())).toBe('unavailable');
  expect(lssCommand).toHaveBeenCalledOnce();
  allowPhoneLss(key, false);
  finish();
  expect(await pending).toBe('unavailable');
  allowPhoneLss(key, true);
  phoneRoomChanged({ ...writable, status: 'retry', members: [] });
  phoneRoomChanged(writable);
  expect(source.view(key)?.lss?.controls).toBeUndefined();
  allowPhoneLss(key, true);
  setHealthSource(() => undefined);
  await setPlayersOn(false);
  await setPlayersOn(true);
  expect(source.view(key)?.lss?.controls).toBeUndefined();
  allowPhoneLss(key, true);
  const next = renewPlayer(ref).party.find(r => r.name === 'Hero')!.token;
  expect(source.view(key)).toBeNull();
  expect(source.view(next)?.lss?.controls).toBeUndefined();
});

it('accepts single slot steps and a long rest only on local sheets', async () => {
  const { token, dispatch, lssCommand } = await setup();
  const step = { type: 'count', key: 'slot:1', by: 1 };
  const rest = { type: 'reset', id: 'long' };
  expect(await source.act(token('Hero'), step)).toBe(false);
  expect(await source.act(token('Hero'), rest)).toBe(false);
  expect(await source.act(token('Local'), { ...step, key: 'slot:2' })).toBe(false);
  expect(await source.act(token('Local'), { ...step, by: 2 })).toBe(false);
  expect(dispatch).not.toHaveBeenCalled();
  for (const by of [1, -1]) {
    expect(await source.act(token('Local'), { ...step, by })).toBe(true);
    expect(dispatch).toHaveBeenLastCalledWith('count', expect.objectContaining({ key: 'slot:1', limit: 2, by }));
  }
  expect(await source.act(token('Local'), rest)).toBe(true);
  expect(dispatch).toHaveBeenLastCalledWith('reset', expect.objectContaining({ keys: ['slot:1'] }));
  expect(lssCommand).not.toHaveBeenCalled();
});

it('keeps a linked bag local, resolves only its items and clears equipment on the last spend', async () => {
  const { token, ref, lssCommand } = await setup();
  const key = token('Hero');
  expect(await source.act(key, { type: 'inventoryAdd', name: 'Shield', quantity: 1 })).toBe(true);
  const item = source.view(key)!.card.inventory![0]!;
  expect(source.view(key)!.itemEntries).toEqual([item.id]);
  expect(source.entry(key, '', item.id)).toEqual({ type: 'item', title: 'Щит', fields: {}, body: 'Броня' });
  expect(source.entry(key, 'Shield')?.type).toBe('spell');
  expect(source.entry(token('Local'), '', item.id)).toBeNull();
  const equip = { type: 'inventoryEquip', id: item.id, equipped: true };
  expect(await source.act(key, equip)).toBe(true);
  expect(getCard(ref)?.inventory?.[0]?.equipped).toBe(true);
  expect(await source.act(key, { type: 'inventoryStep', id: item.id, by: -1 })).toBe(true);
  expect(source.view(key)!.card.inventory![0]?.equipped).toBeFalsy();
  expect(await source.act(key, equip)).toBe(false);
  expect(await source.act(key, { type: 'inventoryRemove', id: item.id })).toBe(true);
  expect(source.entry(key, '', item.id)).toBeNull();
  expect(lssCommand).not.toHaveBeenCalled();
});

it('applies local coin deltas against current balances and blocks live and stale LSS changes', async () => {
  const { token, lssCommand } = await setup();
  const key = token('Local');
  const gain = { type: 'inventoryCoins', coin: 'gp', delta: 12 };
  expect(await source.act(key, gain)).toBe(true);
  expect(await source.act(key, { ...gain, delta: -5 })).toBe(true);
  expect(await source.act(key, { ...gain, coin: 'cp', delta: 3 })).toBe(true);
  for (const delta of [0, -8, 1.5, 1000000, '5']) expect(await source.act(key, { ...gain, delta })).toBe(false);
  expect(await source.act(key, { ...gain, coin: '__proto__' })).toBe(false);
  expect(source.view(key)?.card.stats).toMatchObject({ coins: { gp: 7, cp: 3 } });
  expect(source.view(token('Hero'))?.lss?.details.coins).toEqual({ gp: 7, sp: 0 });
  expect(await source.act(token('Hero'), gain)).toBe(false);
  phoneRoomChanged({ ...room, status: 'retry', members: [] });
  expect(await source.act(token('Hero'), gain)).toBe(false);
  expect(lssCommand).not.toHaveBeenCalled();
});

it('allows a linked player to adjust the SG wallet independently of LSS across reconnects', async () => {
  const { token, lssCommand, ref } = await setup();
  const key = token('Hero');
  const gain = { type: 'inventoryCoins', wallet: 'sg', coin: 'gp', delta: 10 };
  expect(await source.act(key, { ...gain, wallet: 'lss' })).toBe(false);
  expect(await source.act(key, gain)).toBe(true);
  expect(source.view(key)?.card.stats).toMatchObject({ coins: { gp: 10 } });
  expect(source.view(key)?.lss?.details.coins?.['gp']).toBe(7);
  phoneRoomChanged({ ...room, status: 'retry', members: [] });
  expect(await source.act(key, { ...gain, delta: -11 })).toBe(false);
  expect(await source.act(key, { ...gain, delta: -2 })).toBe(true);
  phoneRoomChanged(room);
  expect(source.view(key)?.lss?.details.coins?.['gp']).toBe(7);
  expect(source.view(key)?.card.stats).toMatchObject({ coins: { gp: 8 } });
  expect(getCard(ref)?.stats).toMatchObject({ coins: { gp: 8 } });
  expect(lssCommand).not.toHaveBeenCalled();
});

it('allows SG feature steps on linked phones without granting LSS commands or local slot changes', async () => {
  const { token, ref, dispatch, lssCommand } = await setup();
  const card = getCard(ref)!;
  const featureList = [{ id: 'focus', origin: 'class', name: 'Focus', description: 'SG', uses: 4 }];
  saveCard('vault', { ...card, stats: { ...card.stats as object, featureList } });
  const key = token('Hero');
  expect(source.view(key)?.lss?.stats).toMatchObject({ featureList });
  expect(source.view(key)?.lss?.controls).toBeUndefined();
  const step = { type: 'count', key: 'feature:focus', by: 1 };
  expect(await source.act(key, step)).toBe(true);
  expect(dispatch).toHaveBeenLastCalledWith('count', { card: card.id, key: step.key, by: 1, limit: 4 });
  expect(await source.act(key, { ...step, key: 'slot:1' })).toBe(false);
  expect(await source.act(key, { ...step, key: 'feature:hidden-counter' })).toBe(false);
  expect(await source.act(token('Local'), step)).toBe(false);
  phoneRoomChanged({ ...room, status: 'retry', members: [] });
  expect(await source.act(key, { ...step, by: -1 })).toBe(true);
  expect(lssCommand).not.toHaveBeenCalled();
});

it('projects one combat state for a phone and returns to the intact tracker on disconnect', async () => {
  const { token, state, ref } = await setup();
  const key = token('Hero');
  const display = () => phoneCombat(source.view(key));
  const actor = {
    id: 'hero', card: ref, hp: 9, maxHp: 15, side: 'party' as const, conditions: ['Prone', 'Истощение', 'Marked'],
    name: 'Hero', init: 10, bonus: 1, ac: 14, hidden: false, portrait: null,
  };
  state.initiative.combatants = [actor];
  state.initiative.turn = actor.id;
  state.initiative.round = 3;
  expect(display().live).toEqual({ hp: 0, maxHp: 22, down: true, conditions: [], turn: true, round: 3 });
  expect(display().headerHp).toBe(false);
  expect(actor.hp).toBe(9);
  expect(actor.conditions).toHaveLength(3);
  phoneRoomChanged({ ...room, status: 'retry', members: [] });
  expect(display().headerHp).toBe(true);
  expect(display().live).toMatchObject({ hp: 9, maxHp: 15, down: false, conditions: [] });
  phoneRoomChanged({ ...room, members: [{ ...hero, current: 13 }] });
  expect(display().live).toMatchObject({ hp: 13, down: false });
  state.initiative.combatants = [{ ...actor, out: true }];
  expect(display().live?.down).toBe(true);
  phoneRoomChanged({ ...room, status: 'idle', members: [] });
  expect(display().live).toMatchObject({ hp: 9, maxHp: 15, conditions: actor.conditions });
});

it('accepts only local HP deltas and temporary HP for the QR owner, never a maximum or a live LSS change', async () => {
  const { token, lssCommand, port } = await setup();
  const key = token('Local');
  const hp = () => source.view(key)?.health;
  expect(hp()).toEqual({ current: 8, max: 8, temp: 0 });
  const temp = { type: 'setTempHp', before: 0, amount: 5 };
  expect(await source.act(key, temp)).toBe(true);
  expect(await source.act(key, temp)).toBe(false);
  const damage = { type: 'adjustHp', amount: -7, ref: { id: 'Hero', scope: 'vault' } };
  const response = await fetch('http://127.0.0.1:' + port + '/api/' + key + '/action', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(damage),
  });
  expect(response.ok).toBe(true);
  expect(hp()).toEqual({ current: 6, max: 8, temp: 0 });
  for (const amount of [0, 0.4, '2', 1000000, null]) expect(await source.act(key, { ...damage, amount })).toBe(false);
  expect(await source.act(key, { type: 'setMaxHp', amount: 50 })).toBe(false);
  expect(source.view(token('Hero'))?.health).toBeUndefined();
  expect(await source.act(token('Hero'), damage)).toBe(false);
  phoneRoomChanged({ ...room, status: 'retry', members: [] });
  expect(await source.act(token('Hero'), temp)).toBe(false);
  expect(await source.act('bogus', damage)).toBe(false);
  expect(lssCommand).not.toHaveBeenCalled();
});

it('edits only the linked local hero and opens descriptions outside combat without bypassing LSS', async () => {
  const { token, port, ref, lssCommand } = await setup();
  const key = token('Local');
  const name = systemOf(system).tracker.conditions.list.find(n => systemOf(system).tracker.conditions.entry?.(n).includes('Prone'))!;
  const add = { type: 'addCondition', name, ref };
  expect(source.entry(key, name)).toBeNull();
  const response = await fetch('http://127.0.0.1:' + port + '/api/' + key + '/action', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(add),
  });
  expect(response.ok).toBe(true);
  expect(source.view(key)?.sheetConditions).toEqual([name]);
  expect(source.entry(key, name)?.body).toBe('On the ground');
  expect(source.view(token('Hero'))?.sheetConditions).toBeUndefined();
  expect(source.entry(token('Hero'), name)?.body).toBe('On the ground');
  expect(await source.act(key, add)).toBe(false);
  expect(await source.act(key, { ...add, name: 'Shield' })).toBe(false);
  expect(await source.act(key, { type: 'removeCondition', name })).toBe(true);
  expect(source.entry(key, name)).toBeNull();
  expect(await source.act(token('Hero'), add)).toBe(false);
  phoneRoomChanged({ ...room, status: 'retry', members: [] });
  expect(await source.act(token('Hero'), add)).toBe(false);
  expect(await source.act('bogus', add)).toBe(false);
  expect(lssCommand).not.toHaveBeenCalled();
});

it('accepts a physical rest roll once for the QR owner and never rests a connected LSS hero', async () => {
  const { token, ref, port, lssCommand } = await setup();
  const key = token('Local');
  await source.act(key, { type: 'adjustHp', amount: -6 });
  const req = { type: 'rest', kind: 'short', before: source.view(key)?.health, rolls: [3], spent: 0, counters: [], ref };
  const response = await fetch('http://127.0.0.1:' + port + '/api/' + key + '/action', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req),
  });
  expect(response.ok).toBe(true);
  expect(source.view(key)?.health?.current).toBe(5);
  expect(await source.act(key, req)).toBe(false);
  expect(await source.act(token('Hero'), { ...req, before: { current: 8, max: 8, temp: 0 } })).toBe(false);
  expect(await source.act(key, { ...req, kind: 'long', before: source.view(key)?.health, spent: 1, rolls: [], counters: [0] })).toBe(true);
  expect(source.view(key)?.health?.current).toBe(8);
  expect(lssCommand).not.toHaveBeenCalled();
});

it('projects local inspiration on a linked phone until LSS changes it without writing the imported sheet', async () => {
  const { state, token, ref, lssCommand } = await setup();
  const live = { ...room, members: [{ ...hero, details: { ...hero.details!, inspiration: false } }] };
  const edit = { adventure: 'Game', member: hero.id, source: false, value: true };
  const granted = setInspiration(state.initiative, edit);
  const projected = withInspiration(live, granted.inspiration);
  phoneRoomChanged(projected);
  expect(projected.members[0]?.localInspiration).toBe(true);
  expect(live.members[0]?.details.inspiration).toBe(false);
  expect(source.view(token('Hero'))?.lss?.stats).toMatchObject({ inspiration: true });
  expect(getCard(ref)?.stats).not.toHaveProperty('inspiration', true);
  expect(lssCommand).not.toHaveBeenCalled();
  expect(syncInspiration(granted, live)).toBe(granted);
  const spent = setInspiration(granted, { ...edit, value: false });
  phoneRoomChanged(withInspiration(live, spent.inspiration));
  expect(source.view(token('Hero'))?.lss?.stats).toMatchObject({ inspiration: false });
  expect(withInspiration({ ...live, adventure: 'Other' }, granted.inspiration).members[0]?.localInspiration).toBeUndefined();
  expect(syncInspiration(granted, { ...live, members: [{ ...hero, details: { ...hero.details!, inspiration: true } }] }).inspiration).toEqual([]);
});

it('shows only concentration and check damage from the local tracker to a linked player', async () => {
  const { state, ref, token } = await setup();
  state.initiative = {
    turn: 'pc', round: 1, combatants: [{ id: 'pc', card: ref, hp: 12, maxHp: 30, conditions: ['Concentration', 'hidden-local'],
      focus: { checks: [27], remote: { id: hero.id, current: 12, temp: 0, max: 30 } } }],
  } as typeof state.initiative;
  const live = source.view(token('Hero'))?.live;
  expect(live?.conditions).toEqual(['Concentration']);
  expect(live?.focusChecks).toEqual([27]);
  expect(JSON.stringify(live)).not.toContain('hidden-');
});

it('shares a reveal between local phones without exposing the solution or accepting a stale tap', async () => {
  const { token, state } = await setup();
  const id = 'a4d16e95-06ff-453d-9e83-123456789012';
  const note = template('lock');
  state.handouts = { current: 'private.note.json', note, reveal: { id, open: false } };
  const action = { type: 'reveal', id, answer: '1707' };
  const front = source.view(token('Local'))?.handout;
  expect(front?.note?.text).toBe(note.text);
  expect(front?.note?.interaction).toBeUndefined();
  expect(await source.act(token('Hero'), { ...action, answer: '0000' })).toBe(false);
  expect(await source.act(token('Hero'), action)).toBe(true);
  expect(source.view(token('Local'))?.handout?.note?.text).toBe(note.interaction!.hidden);
  state.handouts = run(handouts, state.handouts, 'flipReveal');
  expect(await source.act(token('Hero'), action)).toBe(false);
  expect(source.view(token('Local'))?.handout?.open).toBe(false);
});
