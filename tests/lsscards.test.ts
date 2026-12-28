import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readDetails } from '../src/main/lssSnapshot';
import { blankCharacter } from '../src/systems/dnd5e/character';
import { roomStats } from '../src/systems/dnd5e/lssRoom';
import { lssImporter } from '../src/systems/dnd5e/importer';
import type { RoomMember } from '../src/shared/lssRoom';
import { getCard, listCards, saveCard, setCardsVault } from '../src/main/cards';
import { roomCard } from '../src/main/lssCards';

vi.mock('electron', () => ({ app: { getAppPath: () => process.cwd() }, BrowserWindow: { getAllWindows: () => [] } }));
const system = 'dnd5e-2024';
const member: RoomMember = {
  id: 'm', name: 'Мира', freshness: 'current', current: 0, temp: 3, max: 23, ac: 15, level: 4,
  details: readDetails({
    attributes: { dex: { score: 18 } }, skills: [{ id: 'sleight of hand', modifier: 9, isProf: 2 }],
    saves: { str: { modifier: 6 } }, passives: { insight: { value: 17 } },
    spellcasting: { saveDC: 13, attackBonus: '+5' }, spellSlots: [{ amount: 4, filled: 2 }, { amount: 1e15 }],
    preparedSpells: [{ level: 0, name: 'Свет' }], resources: [{ name: 'Огонь', current: 0, max: 2 }],
    attacks: [{name:'Лук', attackBonus:'+6', damage:'1d8'}], avatar: 'private', catalog: { spells: null },
  }),
};
const adventure = 'Game';
const folder = 'Game/party';
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'sg-room-cards-'));
  setCardsVault(root, null);
});
afterEach(() => {
  setCardsVault(null, null);
  rmSync(root, {recursive:true,force:true});
});
const context = () => ({ root, system, member, importer: lssImporter, folder });
const request = { adventure, member: member.id };
const local = (location = folder, edition = system) => saveCard('vault', {
  id: '', name: 'Местное имя', system: edition, kind:'character', format:1, lang:'ru', tags:['hero'], notes:'GM',
  portraits:['image.jpg'], stats: blankCharacter(), links:{ other:'keep' },
}, location);

it('uses LSS final modifiers and resource values without mutating the local sheet', () => {
  const d = member.details!;
  expect(d.saves['str']).toBe(6);
  expect(d.passives['insight']).toBe(17);
  expect(d.skills['sleight-of-hand']?.modifier).toBe(9);
  expect(d.resources[0]?.current).toBe(0);
  expect(d.slots).toEqual([{ amount:4, filled:2, level:1, pact:false }]);
  expect(d).not.toHaveProperty('avatar');
  const base = blankCharacter();
  base.text.features = 'Keep';
  const stats = roomStats(member, base);
  expect(stats).toMatchObject({ac:15, hpMax:23, abilities:{dex:18,str:10}, skills:{'sleight-of-hand':2},
    attacks:[{name:'Лук',bonus:'+6'}], spellcasting:{dc:13,attack:5,spells:{0:'Свет'}}, text:{features:'Keep'}});
  expect(base.abilities.dex).toBe(10);
  expect(base.skills).toEqual({});
  expect(roomStats({...member, freshness:'stale'}, base)).toBe(base);
});

it('creates one persistent party card and rejects stale or duplicate requests', async () => {
  const create = {...request, action:'create' as const};
  expect(await roomCard(create, () => ({...context(), member:{...member,freshness:'stale'}}))).toBeNull();
  const results = await Promise.all([roomCard(create,context), roomCard(create,context)]);
  expect(results.filter(Boolean)).toHaveLength(1);
  const c = listCards().find(x=>x.links?.['lss'] === member.id)!;
  expect(c.folder).toBe(folder);
  expect(getCard(c.ref)).toMatchObject({name:'Мира',side:'party',stats:{hpMax:23}});
});

it('preserves local metadata, rejects conflicts, and allows pause, resume and unlink', async () => {
  const ref = local();
  const original = getCard(ref);
  const act = (action: 'link' | 'pause' | 'resume' | 'unlink', card = ref.id) => roomCard({...request,card,action},context);
  expect(await act('link',local('Other/party').id)).toBeNull();
  expect(await act('link',local(folder, 'pf2e').id)).toBeNull();
  expect(await act('link')).toEqual(ref);
  expect(await act('link',local().id)).toBeNull();
  await act('pause');
  expect(getCard(ref)).toMatchObject({roomPaused:true,roomCharacter:'m',notes:'GM',links:{other:'keep'}});
  await act('resume');
  expect(getCard(ref)?.roomPaused).toBeUndefined();
  await act('unlink');
  expect(getCard(ref)).toEqual(original);
});

it('seeds a wallet once and keeps phone purchases when reopening the sheet or resolving a difference', async () => {
  const { initializeRoomWallets } = await import('../src/main/lssCards');
  const { updateInventory, updateSheetStats } = await import('../src/main/cards');
  const { differences, reconcile } = await import('../src/systems/dnd5e/wallet');
  const ref = local();
  const linked = { ...member, details: { ...member.details!, coins: { gp: 7, sp: 4 } } };
  await roomCard({ ...request, action: 'link', card: ref.id }, context);
  const load = () => getCard(ref)!.stats as ReturnType<typeof blankCharacter>;
  initializeRoomWallets(adventure, system, [{ ...linked, freshness: 'stale' }], lssImporter);
  expect(load().coins).toBeUndefined();
  initializeRoomWallets(adventure, system, [linked], lssImporter);
  const before = load();
  expect(before.coins).toEqual({ gp: 7, sp: 4 });
  expect(updateInventory(ref, { type: 'inventoryCoins', wallet: 'sg', coin: 'gp', delta: -2 }, {})).toBe(true);
  expect(updateSheetStats(ref, before, { ...before, ac: 17 })).toBe(false);
  initializeRoomWallets(adventure, system, [linked], lssImporter);
  expect(roomStats(linked, load()).coins).toEqual({ gp: 5, sp: 4 });
  expect(differences(load(), linked.details.coins)).toEqual([]);
  const changed = { gp: 7, sp: 2 };
  expect(differences(load(), changed)).toEqual(['sp']);
  expect(reconcile(load(), changed, true).coins).toEqual({ gp: 5, sp: 2 });
  const kept = reconcile(load(), changed, false);
  expect(updateSheetStats(ref, load(), kept)).toBe(true);
  expect(differences(load(), changed)).toEqual([]);
  expect(load().coins).toEqual({ gp: 5, sp: 4 });
});

it('does not replace existing savings or an explicit zero on first link', async () => {
  const { initWallet, differences, reportedCoins } = await import('../src/systems/dnd5e/wallet');
  const linked = { ...member, details: { ...member.details!, coins: { gp: 8 } } };
  for (const gp of [0, 3]) {
    const stats = { ...blankCharacter(), coins: { gp } };
    expect(initWallet(linked, stats)).toBe(stats);
    expect(differences(stats, linked.details.coins)).toEqual(['gp']);
  }
  const agreed = initWallet(linked, { ...blankCharacter(), coins: { gp: 8 }, coinSource: { gp: 10 } });
  expect(differences({ ...agreed, coins: { gp: 5 } }, { gp: 8 })).toEqual([]);
  expect(initWallet(linked, agreed)).toBe(agreed);
  expect(reportedCoins({ cp: -1, gp: 3.5, sp: 0, invalid: 8 })).toEqual({ sp: 0 });
});
