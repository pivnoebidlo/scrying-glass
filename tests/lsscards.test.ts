import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readDetails } from '../src/systems/dnd5e/roomRules';
import { blankCharacter } from '../src/systems/dnd5e/character';
import { roomStats, sheetAccess, sheetComparison } from '../src/systems/dnd5e/lssRoom';
import { lssImporter } from '../src/systems/dnd5e/importer';
import { importId } from '../src/shared/cards';
import { linkedId, roomChoices, type RoomMember } from '../src/shared/lssRoom';
import { getCard, listCards, saveCard, setCardsVault, importCards, updateFromExport } from '../src/main/cards';
import { roomCard } from '../src/main/lssCards';

vi.mock('electron', () => ({ app: { getAppPath: () => process.cwd() }, BrowserWindow: { getAllWindows: () => [] } }));
const system = 'dnd5e-2024';
it('reads keyed LSS counters without granting commands from object keys', () => {
  const mark = { id: 'resource-123', name: 'Метка охотника', current: 2, max: 2 };
  const details = readDetails({ resources: { [mark.id]: mark, empty: null, broken: {}, other: { name: 'A', current: 0 } } });
  expect(details.resources).toEqual([mark, { name: 'A', current: 0 }]);
  expect(details.resources[1]?.id).toBeUndefined();
  expect(readDetails({ resources: [mark] }).resources).toEqual([mark]);
});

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

const mira = '1234567890abcdef12345678';
const other = 'abcdef1234567890abcdef12';
function exportFile(id: string, name = 'Мира', edition = '2024') {
  const file = join(root, id + '.json');
  writeFileSync(file, JSON.stringify({
    jsonType: 'character', _id: id, edition, data: JSON.stringify({ name: { value: name } }),
  }));
  return file;
}
const loadParty = (file: string, game = adventure) =>
  importCards([file], 'vault', game + '/party', false, system, game);

it('limits LSS matches to the target campaign and edition, even for identical names', async () => {
  const file = exportFile(mira);
  expect((await loadParty(file, 'Game 2')).count).toBe(1);
  expect((await loadParty(file)).count).toBe(1);
  const own = listCards().find(c => c.folder === folder)!;
  const again = await loadParty(exportFile(mira, 'Мира II'));
  expect(again.matches.map(m => m.ref)).toEqual([own.ref]);
  expect((await loadParty(exportFile(other))).count).toBe(1);
  expect((await loadParty(exportFile(mira, 'Мира', '2014'))).count).toBe(1);
  expect(() => updateFromExport(own.ref, exportFile(other), 'lss')).toThrow(/LSS/);
  expect(getCard(own.ref)?.links?.['lss']).toBe(mira);
});

it('matches a manual link in another folder of this adventure and protects it against an unrelated export', async () => {
  const ref = local(adventure + '/monsters');
  const ctx = () => ({ ...context(), member: { ...member, id: mira } });
  await roomCard({ adventure, member: mira, card: ref.id, action: 'link' }, ctx);
  expect(importId(getCard(ref)!, 'lss')).toBe(mira);
  expect((await loadParty(exportFile(mira))).matches.map(m => m.ref)).toEqual([ref]);
  expect(() => updateFromExport(ref, exportFile(other), 'lss')).toThrow(/LSS/);
  expect(getCard(ref)?.notes).toBe('GM');
});

it('detaches an imported sheet without losing its source and reconnects only by explicit request', async () => {
  const file = exportFile(mira);
  await loadParty(file);
  const ref = listCards().find(c => c.folder === folder)!.ref;
  const act = (action: 'link' | 'unlink' | 'create' | 'pause', id = mira) =>
    roomCard({ adventure, member: id, card: ref.id, action }, () => ({ ...context(), member: { ...member, id } }));
  expect(await act('pause')).toEqual(ref);
  expect(await act('unlink')).toEqual(ref);
  expect(linkedId(listCards().find(c => c.folder === folder)!)).toBeUndefined();
  expect(importId(getCard(ref)!, 'lss')).toBe(mira);
  expect((await loadParty(file)).matches[0]?.ref).toEqual(ref);
  updateFromExport(ref, file, 'lss');
  expect(linkedId(getCard(ref)!)).toBeUndefined();
  expect(await act('create')).toBeNull();
  expect(await act('link', other)).toBeNull();
  expect(await act('link')).toEqual(ref);
  expect(linkedId(getCard(ref)!)).toBe(mira);
  expect(getCard(ref)?.roomPaused).toBeUndefined();
});

it('matches a repeated sheet in a batch and keeps an explicit second copy out of the room', async () => {
  const file = exportFile(mira);
  const batch = await importCards([file, file], 'vault', folder, false, system, adventure);
  expect(batch.count).toBe(1);
  expect(batch.matches).toHaveLength(1);
  const original = batch.matches[0]!.ref;
  await importCards([file], 'vault', folder, true, system, adventure);
  const party = listCards().filter(c => c.folder === folder);
  expect(party).toHaveLength(2);
  expect(party.filter(c => linkedId(c) === mira).map(c => c.ref)).toEqual([original]);
  expect((await loadParty(file)).matches[0]?.ref).toEqual(original);
});

it('limits GM sheet commands to usable grants for this character', () => {
  const hero: RoomMember = {
    ...member, damage: false, heal: true,
    actions: ['hp.temp.set', 'condition.add', 'condition.remove', 'exhaustion.adjust',
      'resource.current.adjust', 'resource.current.reset'],
    details: { ...member.details!, exhaustion: 0, conditions: [{ id: 'prone', locked: true }],
      resources: [{ id: ' ', name: 'Fire', current: 1, max: 2 }, { id: 'r', name: 'Luck', current: 0 }] },
  };
  const room = { status: 'live' as const, members: [hero], write: true };
  expect(sheetAccess(room, hero).commands).toEqual({
    damage: false, heal: true, temp: true, add: true, remove: false, exhaustion: true, charge: false, adjust: true, reset: false,
  });
  expect(sheetAccess({ ...room, pending: [hero.id] }, hero).busy).toBe(true);
  const reading = sheetAccess({ ...room, write: false }, hero);
  expect(reading.live).toBe(hero);
  expect(Object.values(reading.commands).some(Boolean)).toBe(false);
});

it('locks the sheet during reconnect or refresh and distinguishes an intentional pause', () => {
  const room = { status: 'live' as const, members: [member], write: true };
  for (const access of [sheetAccess(undefined, undefined), sheetAccess({ ...room, status: 'retry' }, member),
    sheetAccess(room, { ...member, freshness: 'stale' }), sheetAccess(room, { ...member, freshness: 'missing' })]) {
    expect(access).toMatchObject({ live: undefined, writable: false, waiting: true });
  }
  expect(sheetAccess(room, member, true)).toMatchObject({ live: undefined, writable: false, waiting: false });
});

it('compares only supplied stats, preserving zero and the local copy even with partial data', () => {
  const base = blankCharacter();
  const original = structuredClone(base);
  const hero = { ...member, details: { ...member.details!, initiative: 0, speed: base.speed } };
  const rows = sheetComparison(base, hero);
  expect(rows.map(row => row.key)).toEqual(['dex', 'ac', 'hpMax', 'speed', 'initiative']);
  expect(rows.find(row => row.key === 'initiative')?.remote).toBe(0);
  expect(roomStats({ ...member, details: undefined }, base)).toMatchObject({ ac: 15, hpMax: 23 });
  expect(base).toEqual(original);
});

it('offers only free room identities for this sheet even when names match', async () => {
  const card = getCard(local())!;
  const reserved = local();
  const room = { adventure, status: 'live' as const, members: [member, { ...member, id: 'other' }] };
  expect(roomChoices(card, room, listCards())).toEqual(room.members);
  expect(roomChoices(card, { ...room, status: 'retry' }, listCards())).toEqual([]);
  await roomCard({ ...request, action: 'link', card: reserved.id }, context);
  await roomCard({ ...request, action: 'pause', card: reserved.id }, context);
  expect(roomChoices(card, room, listCards())).toEqual([room.members[1]]);
  expect(roomChoices(getCard(reserved)!, room, listCards())).toEqual([]);
  expect(roomChoices({ ...card, roomDetached: true, links: { lss: member.id } }, room, listCards())).toEqual([]);
  expect(roomChoices({ ...card, roomDetached: true, links: { lss: 'other' } }, room, listCards())).toEqual([room.members[1]]);
});
