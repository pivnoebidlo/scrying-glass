import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PlayerServer } from '../src/main/playerserver';
import type { Card } from '../src/shared/cards';
import { bookIndex, entryNamesOf, namesInText, publicEntry, sheetText, type BookEntry } from '../src/shared/playerbook';
import type { Entry } from '../src/shared/compendium';
import { fieldMap, packResources, validatePack } from '../src/shared/syspack';
import { afterReset, checkAction, usedAfter, hpShare, lanAddresses, playerCard, playerLive, playerUrl, type PlayerRoll, type PlayerView } from '../src/shared/players';
import type { Combatant } from '../src/modules/initiative/types';
import { changeItems, inventoryAction, MAX_QUANTITY } from '../src/shared/inventory';

const card: Card = {
  format: 1, id: 'secret-id', kind: 'character', system: 'dnd5e-2024', lang: 'en', name: 'Mira', portraits: ['spoilers/mira.png'],
  tags: ['traitor'], description: 'Tall.', side: 'party', notes: 'Betrays the party in act 3', stats: { hp: 10 },
  links: { lss: 'account-id' }, source: { title: 'x' }, origin: { id: 'o', relation: 'variant' },
};
const ref = { scope: 'vault', id: 'secret-id' } as const;
const fighter = (over: Partial<Combatant> = {}): Combatant => ({
  id: 'c1', name: 'Mira', init: 12, bonus: 2, hp: 7, maxHp: 20, ac: 15, side: 'party', portrait: null, hidden: false, conditions: ['Prone'], card: ref, ...over,
});

describe('what a player gets', () => {
  it('includes only the public fields of inventory items', () => {
    const item = { id: 'arrow', name: 'Arrow', quantity: 3, notes: 'Hidden' };
    expect(playerCard({ ...card, inventory: [item] }).inventory).toEqual([{ id: 'arrow', name: 'Arrow', quantity: 3 }]);
  });

  it('the GM\'s notes, tags, links and paths stay home', () => {
    const text = JSON.stringify(playerCard(card));
    for (const secret of ['Betrays', 'traitor', 'account-id', 'spoilers', 'secret-id']) expect(text).not.toContain(secret);
    expect(playerCard(card)).toMatchObject({ name: 'Mira', description: 'Tall.', stats: { hp: 10 } });
  });

  it('only their own character of the fight', () => {
    const enemy = fighter({ id: 'c2', name: 'Ogre', hp: 1, side: 'enemy', card: { scope: 'srd', id: 'ogre' } });
    const live = playerLive({ combatants: [enemy, fighter()], turn: 'c2', round: 3 }, ref);
    expect(live).toEqual({ hp: 7, maxHp: 20, conditions: ['Prone'], down: false, round: 3, turn: false });
    expect(JSON.stringify(live)).not.toContain('Ogre');
    expect(playerLive({ combatants: [enemy], turn: null, round: 1 }, ref)).toBeNull();
  });

  it('their turn, down, a fight not begun', () => {
    expect(playerLive({ combatants: [fighter({ hp: 0 })], turn: 'c1', round: 2 }, ref)).toMatchObject({ turn: true, down: true });
    expect(playerLive({ combatants: [fighter()], turn: null, round: 1 }, ref)?.round).toBe(0);
    expect(hpShare(30, 20)).toBe(1);
    expect(hpShare(-3, 20)).toBe(0);
    expect(hpShare(null, null)).toBe(0);
  });
});

describe('changes to consumables', () => {
  it('removes precisely the selected item, even if it still has stock', () => {
    const arrows = { id: 'arrow', name: 'Arrows', quantity: 20 };
    const potion = { id: 'potion', name: 'Potion', quantity: 1 };
    const action = inventoryAction({ type: 'inventoryRemove', id: 'arrow' })!;
    expect(action).toEqual({ type: 'inventoryRemove', id: 'arrow' });
    expect(changeItems([arrows, potion], action, () => 'new')).toEqual([potion]);
    expect(changeItems([potion], action, () => 'new')).toBeNull();
    expect(inventoryAction({ type: 'inventoryRemove', id: '' })).toBeNull();
  });

  it('adds a new item, checks quantities and ignores unknown rows', () => {
    expect(inventoryAction({ type: 'inventoryAdd', name: '  ', quantity: 1 })).toBeNull();
    expect(inventoryAction({ type: 'inventoryAdd', name: 'Arrow', quantity: 1.5 })).toBeNull();
    expect(inventoryAction({ type: 'inventoryStep', id: 'arrow', by: -2 })).toBeNull();
    const added = changeItems([], { type: 'inventoryAdd', name: 'Arrow', quantity: MAX_QUANTITY }, () => 'arrow')!;
    expect(added).toEqual([{ id: 'arrow', name: 'Arrow', quantity: MAX_QUANTITY }]);
    expect(changeItems(added, { type: 'inventoryStep', id: 'other', by: 1 }, () => 'new')).toBeNull();
    expect(changeItems(added, { type: 'inventoryStep', id: 'arrow', by: 1 }, () => 'new')).toBeNull();
  });
});

describe('the compendium on a phone', () => {
  const entry = (title: string, fields: Entry['fields'] = {}): Entry => ({ title, type: 'spell', fields, body: title });
  const item = (e: Entry, rank = 2, more: string[] = []): BookEntry => ({ entry: e, names: entryNamesOf(e, more), rank });

  it('the names of a sheet: whole words, any shape, ё like е', () => {
    const index = bookIndex([item(entry('Shield')), item(entry('Огненный шар')), item(entry('Fly')), item(entry('Ёж'))]);
    const text = sheetText({ spellcasting: { spells: { 1: ['shield', 'огненный ШАР'] } }, text: { notes: 'A butterfly' }, level: 5 });
    expect(namesInText(index, text).sort()).toEqual(['Shield', 'Огненный шар']);
    expect(namesInText(index, 'еж')).toEqual([]); // too short to be a name
  });

  it('own entries before the book, by rank', () => {
    const mine = entry('Shield', { homebrew: true });
    const index = bookIndex([item(entry('Shield'), 2), item(mine, 0)]);
    expect(index.get('shield')?.entry).toBe(mine);
  });

  it('another translation finds the entry by the English name, and never hides a real name', () => {
    const hands = entry('Огненные руки', { aliases: ['Опаляющие руки'] });
    const real = entry('Щит');
    const index = bookIndex([item(hands, 2, ['Burning Hands']), item(real)], { 'Огненные ладони': 'Burning Hands', Щит: 'Burning Hands', Нечто: 'Unknown' });
    expect(index.get('огненные ладони')?.entry).toBe(hands);
    expect(index.get('опаляющие руки')?.entry).toBe(hands);
    expect(index.get('щит')?.entry).toBe(real);
    expect(index.has('нечто')).toBe(false);
  });

  it('what leaves with an entry', () => {
    const e = publicEntry(entry('Shield', { level: 1, image: 'secret/map.png', overrides: 'dnd/spell/Shield', tags: ['gm'], source: 'Book', aliases: ['x'] }));
    expect(e.fields).toEqual({ level: 1 });
    expect(e.body).toBe('Shield');
  });
});

describe('what a phone may do', () => {
  const limits = { limits: { 'slot:1': 4, 'slot:2': 2 }, resets: { long: ['slot:1', 'slot:2'] } };

  it('spends within the limit and rests', () => {
    expect(checkAction({ type: 'use', key: 'slot:1', used: 3 }, limits)).toEqual({ type: 'use', key: 'slot:1', used: 3 });
    expect(checkAction({ type: 'use', key: 'slot:2', used: 0 }, limits)).toEqual({ type: 'use', key: 'slot:2', used: 0 });
    expect(checkAction({ type: 'reset', id: 'long', extra: 'x' }, limits)).toEqual({ type: 'reset', id: 'long' });
  });

  it('anything else is refused', () => {
    for (const a of [
      null, 'reset', 5, {}, { type: 'hack' },
      { type: 'reset' }, { type: 'reset', id: 'short' }, { type: 'reset', id: 'constructor' }, { type: 'reset', id: 1 },
      { type: 'use', key: 'slot:1', used: 5 },
      { type: 'use', key: 'slot:1', used: -1 },
      { type: 'use', key: 'slot:1', used: 1.5 },
      { type: 'use', key: 'slot:1', used: '2' },
      { type: 'use', key: 'slot:9', used: 1 },
      { type: 'use', key: 'hp', used: 1 },
      { type: 'use', key: '__proto__', used: 0 },
      { type: 'use', key: 'constructor', used: 0 },
    ]) expect(checkAction(a, limits)).toBeNull();
  });

  it('a game without resources allows nothing', () => {
    expect(checkAction({ type: 'use', key: 'slot:1', used: 1 }, { limits: {}, resets: {} })).toBeNull();
    expect(checkAction({ type: 'reset', id: 'long' }, { limits: {}, resets: {} })).toBeNull();
  });

  it('what only the GM changes stays with the GM', () => {
    const sheet = { limits: { sanity: 99, luck: 50 }, resets: { rest: ['luck'], session: ['sanity', 'luck'] }, gmOnly: ['sanity'] };
    expect(checkAction({ type: 'use', key: 'luck', used: 3 }, sheet)).not.toBeNull();
    expect(checkAction({ type: 'use', key: 'sanity', used: 3 }, sheet)).toBeNull();
    expect(checkAction({ type: 'reset', id: 'rest' }, sheet)).not.toBeNull();
    expect(checkAction({ type: 'reset', id: 'session' }, sheet)).toBeNull();
  });

  it('a reset clears only its keys', () => {
    expect(afterReset({ 'slot:1': 2, hunger: 3 }, ['slot:1'])).toEqual({ hunger: 3 });
    expect(afterReset({}, ['slot:1'])).toEqual({});
  });

  it('boxes: a press spends up to it, the last spent gives one back', () => {
    expect(usedAfter(0, 0)).toBe(1);
    expect(usedAfter(1, 3)).toBe(4);
    expect(usedAfter(2, 1)).toBe(1);
    expect(usedAfter(1, 0)).toBe(0);
    expect(usedAfter(3, 0)).toBe(1);
  });
});

describe('a pack says what is marked at the table', () => {
  const field = (key: string, type: string, more: object = {}) => ({ key, type, title: key, ...more });
  const raw = (extra: object = {}) => ({
    scryingGlass: 'system', version: 1, id: 'horror', title: 'Horror',
    sections: [
      { id: 'a', title: 'A', fields: [
        field('sanity', 'number', { max: 99, live: 'gm' }), field('luck', 'number', { max: 50, live: 'both' }), field('hunger', 'track', { boxes: 5, live: 'both' }),
        field('power', 'dots', { max: 5, live: 'both' }), field('size', 'number'), field('wounds', 'track', { boxes: 'size', live: 'both' }),
        field('free', 'number', { live: 'both' }), field('name', 'text', { live: 'both' }),
      ] },
      { id: 'b', title: 'B', kinds: ['monster'], fields: [field('rage', 'track', { boxes: 3, live: 'both' })] },
    ],
    tracker: {}, ...extra,
  });
  const pack = () => {
    const p = validatePack(raw({ resets: [{ id: 'night', title: 'Night', fields: ['hunger', 'power', 'name', 'nothing'] }, { id: 'mad', title: 'Mad', fields: ['sanity'] }, { id: 'empty', title: 'E', fields: ['size'] }] }));
    if (typeof p === 'string') throw new Error(p);
    return p;
  };

  it('live is kept where it can work and dropped elsewhere', () => {
    const f = fieldMap(pack());
    expect(f.get('sanity')?.live).toBe('gm');
    expect(f.get('free')?.live).toBe('both'); // a number without a maximum: up to the card's value
    expect(f.get('name')?.live).toBeUndefined();
  });

  it('resets: known marked fields only, an empty one is gone, none at all is fine', () => {
    expect(pack().resets).toEqual([{ id: 'night', title: 'Night', fields: ['hunger', 'power'] }, { id: 'mad', title: 'Mad', fields: ['sanity'] }]);
    const none = validatePack(raw());
    expect(typeof none !== 'string' && none.resets).toBeUndefined();
  });

  it('limits by the card: boxes from a field, sections of its kind only', () => {
    const sheet = packResources(pack(), { size: 3 }, 'character');
    expect(sheet.limits).toEqual({ sanity: 99, luck: 50, hunger: 5, power: 5, wounds: 3 });
    expect(sheet.gmOnly).toEqual(['sanity']);
    expect(sheet.resets).toEqual({ night: ['hunger', 'power'], mad: ['sanity'] });
    expect(packResources(pack(), { size: 0 }, 'character').limits).not.toHaveProperty('wounds');
    expect(sheet.limits).not.toHaveProperty('rage');
    // A number without a maximum goes up to the card's own value (hit points); none on the card — not marked.
    expect(packResources(pack(), { size: 3, free: 12 }, 'character').limits).toMatchObject({ free: 12 });
    expect(sheet.limits).not.toHaveProperty('free');
    // One card, many creatures: a stat block has no table.
    expect(packResources(pack(), {}, 'monster').limits).toEqual({});
  });

  it('the phone follows it; the old value of a key stays until it is reset', () => {
    const sheet = packResources(pack(), { size: 3 }, 'character');
    expect(checkAction({ type: 'use', key: 'hunger', used: 5 }, sheet)).not.toBeNull();
    expect(checkAction({ type: 'use', key: 'hunger', used: 6 }, sheet)).toBeNull();
    expect(checkAction({ type: 'use', key: 'sanity', used: 40 }, sheet)).toBeNull();
    expect(checkAction({ type: 'reset', id: 'mad' }, sheet)).toBeNull();
    expect(afterReset({ hunger: 2, luck: 9 }, sheet.resets['night']!)).toEqual({ luck: 9 });
  });
});

describe('a roll from a phone', () => {
  const none = { limits: {}, resets: {} };
  it('passes as words to show, cleaned and cut', () => {
    expect(checkAction({ type: 'roll', what: 'Stealth', total: '17', detail: 'd20: 15', tone: 'good', extra: 'x' }, none)).toEqual({ type: 'roll', what: 'Stealth', total: '17', detail: 'd20: 15', tone: 'good' });
    const r = checkAction({ type: 'roll', what: 'a\n<b>'.repeat(50), total: '1'.repeat(40), detail: 'x'.repeat(500), tone: 'evil' }, none) as PlayerRoll;
    expect([r.what.length, r.total.length, r.detail!.length, r.tone]).toEqual([80, 16, 200, undefined]);
    expect(r.what).not.toContain('\n');
  });
  it('without a name or a total it is refused', () => {
    for (const a of [{ type: 'roll', total: '5' }, { type: 'roll', what: 'x' }, { type: 'roll', what: ' ', total: '5' }, { type: 'roll', what: 'x', total: {} }, { type: 'roll', what: 5, total: '5' }]) expect(checkAction(a, none)).toBeNull();
  });
});

describe('addresses on the table\'s network', () => {
  const a = (address: string, family: string | number = 'IPv4', internal = false) => ({ address, family, internal });

  it('the network first, tunnels and sharing after, the rest not at all', () => {
    expect(
      lanAddresses({
        lo0: [a('127.0.0.1', 'IPv4', true)],
        utun3: [a('10.8.0.2')],
        bridge100: [a('192.168.2.1')],
        en0: [a('fe80::1', 'IPv6'), a('192.168.1.34')],
        tailscale0: [a('100.64.0.1')],
        en5: [a('169.254.10.1')],
        Ethernet: [a('172.16.0.9', 4)],
      })
    ).toEqual(['192.168.1.34', '172.16.0.9', '10.8.0.2', '192.168.2.1']);
    expect(lanAddresses({})).toEqual([]);
  });

  it('the link', () => expect(playerUrl('192.168.1.34', 47820, 'abc')).toBe('http://192.168.1.34:47820/p/abc'));
});

describe('the server', () => {
  let server: PlayerServer;
  const view = (hp: number): PlayerView => ({ lang: 'en', card: playerCard(card), portrait: null, live: { hp, maxHp: 20, conditions: [], down: false, round: 0, turn: false }, usage: {}, entries: ['Shield'], conditions: [], puzzle: null });
  let current: PlayerView | null;
  const acted: unknown[] = [];
  const submissions: unknown[] = [];

  function start() {
    const root = mkdtempSync(path.join(tmpdir(), 'sg-players-'));
    mkdirSync(path.join(root, 'player'));
    mkdirSync(path.join(root, 'assets'));
    writeFileSync(path.join(root, 'player/index.html'), '<html>');
    writeFileSync(path.join(root, 'assets/app.js'), 'ok');
    writeFileSync(path.join(root, 'assets/system-test.js'), 'rules');
    writeFileSync(path.join(root, 'secret.js'), 'no');
    writeFileSync(path.join(root, 'portrait.png'), 'png');
    writeFileSync(path.join(root, 'notes.txt'), 'no');
    current = view(10);
    server = new PlayerServer({
      view: (t) => (t === 'good' ? current : null),
      portrait: async (t) => (t === 'good' ? path.join(root, 'portrait.png') : t === 'text' ? path.join(root, 'notes.txt') : null),
      act: async (t, a) => {
        if (t !== 'good' || (a as { ok?: boolean }).ok !== true) return false;
        acted.push(a);
        return true;
      },
      entry: (t, name) => (t === 'good' && name === 'Щит и меч' ? { title: name, type: 'spell', fields: {}, body: 'text' } : null),
      submitAdvancement: async (t, body) => {
        if (t !== 'good') return false;
        submissions.push(body);
        return true;
      },
    }, root);
    return server.listen(0);
  }

  // Raw paths: fetch would tidy «..» away before sending.
  const get = (port: number, url: string, method = 'GET') =>
    new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((resolve, reject) => {
      const req = request({ port, path: url, method, host: '127.0.0.1' }, (res) => {
        let body = '';
        res.on('data', (c: Buffer) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
      });
      req.on('error', reject);
      req.end();
    });

  afterEach(() => server.close());

  it('accepts a larger draft with its sheet token without raising the regular action limit', async () => {
    const port = await start();
    const url = `http://127.0.0.1:${port}/api/`;
    const changes = [{ key: 'feat_text', before: '', after: 'Черта '.repeat(400) }];
    const body = JSON.stringify(changes);
    const post = (route: string) => fetch(url + route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    expect((await post('bad/advancement')).status).toBe(404);
    expect((await post('good/action')).status).toBe(413);
    expect((await post('good/advancement')).status).toBe(204);
    expect(submissions).toEqual([changes]);
  });

  it('the token opens one sheet, anything else — nothing', async () => {
    const port = await start();
    expect(JSON.parse((await get(port, '/api/good/view')).body).live.hp).toBe(10);
    expect((await get(port, '/api/bad/view')).status).toBe(404);
    expect((await get(port, '/api/__proto__/view')).status).toBe(404);
    expect((await get(port, '/api/bad/events')).status).toBe(404);
    expect((await get(port, '/api/bad/portrait')).status).toBe(404);
    expect((await get(port, '/')).status).toBe(404);
    expect((await get(port, '/api/good/view', 'POST')).status).toBe(405);
  });

  it('files: the page and its code, and not a step aside', async () => {
    const port = await start();
    const page = await get(port, '/p/whatever');
    expect(page.status).toBe(200);
    expect(page.headers['content-security-policy']).toContain("default-src 'self'");
    expect((await get(port, '/assets/app.js')).body).toBe('ok');
    expect((await get(port, '/assets/system-test.js')).headers['cache-control']).toBe('no-store');
    expect((await get(port, '/assets/../secret.js')).status).toBe(404);
    expect((await get(port, '/assets/..%2Fsecret.js')).status).toBe(404);
    expect((await get(port, '/assets/%2e%2e/secret.js')).status).toBe(404);
    expect((await get(port, '/assets/%E0%A4%A')).status).toBe(400);
    expect((await get(port, '/secret.js')).status).toBe(404);
  });

  it('an entry: only what the source allows, the name as it was typed', async () => {
    const port = await start();
    expect(JSON.parse((await get(port, `/api/good/entry?name=${encodeURIComponent('Щит и меч')}`)).body).body).toBe('text');
    expect((await get(port, '/api/good/entry?name=Secret')).status).toBe(404);
    expect((await get(port, '/api/good/entry')).status).toBe(404);
    expect((await get(port, `/api/bad/entry?name=${encodeURIComponent('Щит и меч')}`)).status).toBe(404);
  });

  const post = (port: number, url: string, body: string, type = 'application/json') =>
    new Promise<number>((resolve, reject) => {
      const req = request({ port, path: url, method: 'POST', host: '127.0.0.1', headers: { 'Content-Type': type } }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      req.on('error', reject);
      req.end(body);
    });

  it('the way in: one address, JSON, a known token, what the source allows', async () => {
    const port = await start();
    expect(await post(port, '/api/good/action', '{"ok":true}')).toBe(204);
    expect(acted).toEqual([{ ok: true }]);
    expect(await post(port, '/api/good/action', '{"ok":false}')).toBe(400);
    expect(await post(port, '/api/bad/action', '{"ok":true}')).toBe(404);
    expect(await post(port, '/api/good/action', 'not json')).toBe(400);
    expect(await post(port, '/api/good/action', '{"ok":true}', 'text/plain')).toBe(415);
    expect(await post(port, '/api/good/action', JSON.stringify({ ok: true, pad: 'x'.repeat(2000) }))).toBe(413);
    expect(await post(port, '/api/good/view', '{"ok":true}')).toBe(405);
    expect(await post(port, '/p/good', '{"ok":true}')).toBe(405);
    expect(acted).toHaveLength(1);
  });

  it('a portrait is a picture', async () => {
    const port = await start();
    const res = await get(port, '/api/good/portrait');
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.body).toBe('png');
  });

  it('changes reach the phone, repeats do not; a dead link ends the stream', async () => {
    const port = await start();
    const chunks: string[] = [];
    const ended = new Promise<void>((resolve) => {
      request({ port, path: '/api/good/events', host: '127.0.0.1' }, (res) => {
        res.setEncoding('utf8');
        res.on('data', (c: string) => chunks.push(c));
        res.on('end', resolve);
      }).end();
    });
    await expect.poll(() => chunks.length).toBe(1);
    expect(server.connected('good')).toBe(1);
    server.refresh();
    current = view(3);
    server.refresh();
    await expect.poll(() => chunks.length).toBe(2);
    expect(chunks[1]).toContain('"hp":3');
    current = null;
    server.refresh();
    await ended;
    expect(chunks.join('')).toContain('event: gone');
    await expect.poll(() => server.connected('good')).toBe(0);
  });
});

describe('a sheet and the codes on the players\' screen', () => {
  it('the path of a sheet holds its ref, nothing else is one', async () => {
    const { cardHandout, handoutRef } = await import('../src/modules/handouts/types');
    expect(handoutRef(cardHandout({ scope: 'vault', id: 'a:b' }))).toEqual({ scope: 'vault', id: 'a:b' });
    expect(handoutRef('card:nowhere:x')).toBeNull();
    expect(handoutRef('handouts/map.png')).toBeNull();
  });
  it('the codes go away after a launch: the server is off then', async () => {
    const mod = (await import('../src/modules/players/main')).default;
    expect(mod.init!({ used: {}, codes: true }, {} as never).codes).toBe(false);
    expect(mod.actions.showCodes({ used: {} }, { on: true }).codes).toBe(true);
  });
});

it('keeps item descriptions across quantity changes and rejects outdated edits', () => {
  const item = { id: 'one', name: 'Potion', quantity: 2 };
  const action = inventoryAction({ type: 'inventoryDescribe', id: 'one', before: '', description: ' Heal  ' })!;
  const rows = changeItems([item], action, () => '')!;
  expect(rows[0]?.description).toBe('Heal');
  expect(changeItems(rows, { type: 'inventoryStep', id: 'one', by: -1 }, () => '')?.[0])
    .toMatchObject({ description: 'Heal', quantity: 1 });
  expect(changeItems(rows, action, () => '')).toBeNull();
  expect(inventoryAction({ ...action, description: 'x'.repeat(1501) })).toBeNull();
});
