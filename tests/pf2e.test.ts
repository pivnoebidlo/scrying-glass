import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { degreeOf, parseDice, rollDamage } from '../src/shared/dice';
import { conditionValue } from '../src/systems/tracker';
import { budgetOf, creatureXp, threatOf } from '../src/shared/threat';
import type { Pf2eStats } from '../src/systems/pathbuilder/stats';
import { systemOf, familyOf, sheetInventory } from '../src/systems';
import { advancementFields, registerPacks } from '../src/systems/packs';
import { advancementChanges, applyAdvancement, readAdvancement, rebaseAdvancement } from '../src/shared/advancement';
import { validatePack, type SystemPack } from '../src/shared/syspack';
import { upgradeCard } from '../src/shared/oldcards';
import type { Card } from '../src/shared/cards';
import { entrySubtitle, isEntrySourceUrl, type BuiltinBook, type Entry } from '../src/shared/compendium';
import { fromPathbuilder, pathbuilderImporter, tableFields } from '../src/systems/pathbuilder/adapter';
import { counterKey, fieldMap, packResources } from '../src/shared/syspack';
import { checkAction } from '../src/shared/players';
import { changeItems, inventoryAction } from '../src/shared/inventory';
import { packCombatant } from '../src/systems/packCombatant';
import initiative from '../src/modules/initiative/main';
import players, { type PlayersState } from '../src/modules/players/main';
import { defeated } from '../src/modules/initiative/order';
import { run } from './helpers';

const pack = validatePack(JSON.parse(fs.readFileSync('content/pf2e-core/system/pf2e.json', 'utf8'))) as SystemPack;
const PF = pack.threat!;
const CONDITIONS = (pack.tracker.conditions?.list ?? []) as string[];
const VALUED = (pack.tracker.conditions?.valued ?? []) as string[];
registerPacks([pack]);

describe('Pathfinder 2e: advancement drafts', () => {
  const fields = advancementFields(pack);
  const before = { level: 3, hp: 24, hero: 1, equipment: ['Bedroll'], skills: [{ name: 'Acrobatics', mod: 5, prof: 'T', rank: 1 }] };
  const after = { ...before, level: 4, hp: 30, hero: 0, skills: [{ name: 'Acrobatics', mod: 7, prof: 'E', rank: 2 }] };

  it('only takes supported sheet fields and applies the draft alongside unrelated changes', () => {
    const changes = advancementChanges(fields, before, after);
    expect(changes.map((c) => c.key).sort()).toEqual(['hp', 'level', 'skills']);
    expect(readAdvancement(changes, fields, before)).toEqual(changes);
    const ongoing = { ...before, equipment: ['Lantern'], hero: 2 };
    const applied = applyAdvancement(fields, ongoing, changes)!;
    expect(applied).toMatchObject({ ...after, equipment: ['Lantern'], hero: 2, skills: [{ name: 'Acrobatics', mod: 7, prof: 'E' }] });
    expect(applyAdvancement(fields, applied, changes)).toEqual(applied);
  });

  it('rejects stale changes and lets the player review a rebase', () => {
    const changes = advancementChanges(fields, before, after);
    const edited = { ...before, hp: 28 };
    expect(readAdvancement(changes, fields, edited)).toBeNull();
    expect(applyAdvancement(fields, edited, changes)).toBeNull();
    const rebased = rebaseAdvancement(fields, edited, changes)!;
    expect(advancementChanges(fields, edited, rebased).find((c) => c.key === 'hp')).toEqual({ key: 'hp', before: 28, after: 30 });
  });

  it('rejects unsafe and out-of-scope fields, invalid values and duplicate changes', () => {
    expect(readAdvancement([{ key: 'inventory', before: null, after: 5 }], fields, before)).toBeNull();
    expect(readAdvancement([{ key: 'level', before: 3, after: 3.5 }], fields, before)).toBeNull();
    expect(readAdvancement([{ key: 'hp', before: 24, after: null }], fields, before)).toBeNull();
    const valid = { key: 'level', before: 3, after: 4 };
    expect(readAdvancement([valid, valid], fields, before)).toBeNull();
  });
});

describe('Pathfinder 2e: consumables', () => {
  const field = fieldMap(pack).get('consumables')!;
  const stock = field.columns!.find((c) => c.key === 'stock')!;
  const potion = { _id: '10000000-0000-4000-8000-000000000001', name: 'Healing Potion', stock: 2 };
  const scroll = { _id: '10000000-0000-4000-8000-000000000002', name: 'Scroll', stock: 1 };
  const key = counterKey(field, stock, potion)!;
  const other = counterKey(field, stock, scroll)!;

  it('keeps independent counters as rows move or are renamed, including on an older card', () => {
    const stats = { equipment: ['Healing Potion ×2'] };
    expect(packResources(pack, stats, 'character').counters).toBeUndefined();
    const withConsumables = { ...stats, consumables: [scroll, { ...potion, name: 'Minor Healing Potion' }] };
    expect(packResources(pack, withConsumables, 'character').counters).toEqual({ [key]: { limit: 2 }, [other]: { limit: 1 } });
    expect(packResources(pack, withConsumables, 'monster').counters).toBeUndefined();
  });

  it('checks phone actions and applies them to the shared state one at a time', () => {
    const sheet = packResources(pack, { hero: 1, consumables: [potion, scroll] }, 'character');
    const action = { type: 'count', key, by: 1 } as const;
    expect(checkAction(action, sheet)).toEqual(action);
    expect(checkAction({ ...action, key: 'hero' }, sheet)).toBeNull();
    expect(checkAction({ ...action, by: 2 }, sheet)).toBeNull();
    expect(checkAction({ type: 'use', key, used: 1 }, sheet)).toBeNull();
    expect(checkAction(action, { ...sheet, counters: { [key]: { limit: 2, gmOnly: true } } })).toBeNull();
    const start: PlayersState = { used: {} };
    const spend = (state: PlayersState, by: 1 | -1 = 1) => run(players, state, 'count', { card: 'hero', key, by, limit: 2 });
    const empty = spend(spend(start));
    expect(empty.used['hero']).toEqual({ [key]: 2 });
    expect(spend(empty)).toBe(empty);
    expect(spend(empty, -1).used['hero']).toEqual({ [key]: 1 });
    expect(run(players, empty, 'reset', { card: 'hero', keys: sheet.resets['session'] })).toEqual(empty);
  });

  it('carries forward the actual remainder and allows a restock above the original capacity', () => {
    const card = { system: 'pf2e', stats: { consumables: [potion, scroll] } };
    const usage = { [key]: 1, [other]: 1 };
    const before = sheetInventory(card, usage);
    expect(before.map((item) => item.quantity)).toEqual([1, 0]);
    const buy = inventoryAction({ type: 'inventoryAdd', name: ' healing  potion ', quantity: 3 })!;
    const after = changeItems(before, buy, () => 'new')!;
    expect(after[0]).toMatchObject({ id: potion._id, quantity: 4 });
    expect(sheetInventory({ ...card, inventory: after }, usage)).toEqual(after);
    expect(changeItems(after, { type: 'inventoryStep', id: scroll._id, by: -1 }, () => 'new')).toBeNull();
    expect(changeItems(after, { type: 'inventoryStep', id: scroll._id, by: 1 }, () => 'new')?.[1]?.quantity).toBe(1);
  });
});

describe('Pathfinder 2e: rules', () => {
  it('degrees of success: by 10, and a natural 20 / 1 shift one degree', () => {
    expect(degreeOf(30, 12, 20)).toBe('critical');
    expect(degreeOf(20, 12, 20)).toBe('success');
    expect(degreeOf(19, 12, 20)).toBe('failure');
    expect(degreeOf(10, 3, 20)).toBe('fumble');
    expect(degreeOf(19, 20, 20)).toBe('success');
    expect(degreeOf(25, 1, 20)).toBe('failure');
    expect(degreeOf(5, 1, 20)).toBe('fumble');
  });

  it('a critical hit doubles the whole damage, not the dice', () => {
    const d = rollDamage(parseDice('1d6+3')!, true, 'total');
    expect(d.rolls[0]).toHaveLength(1);
    expect(d.total).toBe((d.rolls[0]![0]! + 3) * 2);
    expect(rollDamage(parseDice('1d6+3')!, true).rolls[0]).toHaveLength(2);
  });

  it('the multiple attack penalty, agile weapons less: a step in the row, two more buttons', () => {
    const steps = (pack.sections.flatMap((x) => x.fields).find((f) => f.key === 'strikes')!.roll as { steps: string[] }).steps;
    expect(steps).toEqual(['0 - row.map', '0 - row.map * 2']);
    const card = (traits: string[]) => upgradeCard({ system: 'pf2e', lang: 'en', stats: { saves: {}, strikes: [{ name: 'Jaws', ranged: false, bonus: 10, traits, damage: '', effects: ['Grab'] }] } } as unknown as Card);
    expect((card([]).stats as { strikes: { map: number; plus: string; kind: string }[] }).strikes[0]).toMatchObject({ map: 5, plus: 'plus Grab', kind: 'Melee' });
    expect((card(['agile']).stats as { strikes: { map: number }[] }).strikes[0]!.map).toBe(4);
  });

  it('the XP budget: creatures by level against the party, budgets by its size', () => {
    expect(creatureXp(PF, 3, 3)).toBe(40);
    expect(creatureXp(PF, -2, 3)).toBe(0);
    expect(creatureXp(PF, 8, 3)).toBeNull();
    expect(budgetOf(PF, PF.levels[2]!, 4)).toBe(80);
    expect(budgetOf(PF, PF.levels[3]!, 5)).toBe(150);
    expect(threatOf(PF, [3, 3], { size: 4, level: 3 })).toMatchObject({ xp: 80, level: 2, next: 120 });
    expect(threatOf(PF, [1, 1], { size: 4, level: 3 }).level).toBe(0);
    expect(threatOf(PF, [9], { size: 4, level: 3 }).level).toBe('beyond');
    expect(threatOf(PF, [null, 3], { size: 4, level: 3 })).toMatchObject({ xp: 40, unknown: 1 });
  });

  it('a valued condition: the name and its number', () => {
    expect(conditionValue('Frightened 2')).toEqual({ name: 'Frightened', value: 2 });
    expect(conditionValue('Off-Guard')).toEqual({ name: 'Off-Guard', value: null });
    expect(VALUED.every((v) => CONDITIONS.includes(v))).toBe(true);
  });

  it('the system: a pack of its own family, the tracker reads a card', () => {
    expect(familyOf('pf2e')).toBe('pf2e');
    expect(systemOf('pf2e').combat({ hp: 20, ac: 18, perception: 7 })).toMatchObject({ hp: 20, ac: 18, initiative: 7 });
    expect(systemOf('pf2e').rank({ level: 6 })).toBe(6);
    expect(systemOf('pf2e').tracker.conditions.entry?.('Frightened 2')).toEqual(['Frightened']);
  });

  it('the types of entries come from the pack, with the line under the title', () => {
    expect(entrySubtitle({ type: 'pf2e-spell', fields: { rank: 3, traditions: ['arcane', 'occult'], act: '◆◆' } } as unknown as Entry)).toBe('Spell 3 · arcane, occult · ◆◆');
    expect(entrySubtitle({ type: 'pf2e-action', fields: { act: '⟲' } } as unknown as Entry)).toBe('Action · ⟲');
  });

  it('an old card gets the fields and keeps everything: an older app reads the same file', () => {
    const old = { level: 1, rarity: 'rare', size: 'med', traits: ['goblin'], abilities: { str: 2 }, saves: { fort: 5, ref: 4, will: 3, note: 'vs. fear' }, hp: 20, hpNote: 'regen', ac: 15, skills: [], interaction: [{ name: 'A', actions: 'reaction', traits: [], text: 'a --- b' }], defensive: [], offensive: [], strikes: [], spellcasting: [{ name: 'Innate', dc: 20, attack: 10, ranks: [{ rank: 1, spells: ['Heal'] }] }] };
    const c = upgradeCard({ system: 'pf2e', lang: 'ru', stats: old } as unknown as Card);
    const s = c.stats as Record<string, any>;
    expect(s).toMatchObject({ str: 2, dex: 0, fort: 5, will: 3, save_note: 'vs. fear', hp_note: 'regen', class: 'Существо', badges: ['rare', 'Средний', 'goblin'] });
    expect(s['interaction'][0]).toMatchObject({ act: '⟲', text: 'a\n\n---\n\nb' });
    expect(s['spell_text']).toBe('**Innate** КС 20, атака {1d20+10}; **Ранг 1** [[Heal]]');
    expect(s['saves']).toEqual(old.saves);
    expect(s['abilities']).toEqual(old.abilities);
    expect(upgradeCard(c)).toBe(c);
  });
});

describe('Pathfinder 2e: the data (content/pf2e-core)', () => {
  const cards = JSON.parse(fs.readFileSync('content/pf2e-core/bestiary/pf2e.json', 'utf8')) as Card<Pf2eStats>[];
  const book = JSON.parse(fs.readFileSync('content/pf2e-core/compendium/pf2e.en.json', 'utf8')) as BuiltinBook;
  const ru = JSON.parse(fs.readFileSync('content/pf2e-core/compendium/pf2e.ru.json', 'utf8')) as BuiltinBook;
  const titles = new Set(book.entries.map((e) => e.title));

  it('bestiary cards have sane numbers and unique ids', () => {
    expect(cards.length).toBeGreaterThan(400);
    expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    for (const c of cards) {
      expect(c.system).toBe('pf2e');
      expect(c.stats.level, c.name).toBeGreaterThanOrEqual(-1);
      expect(c.stats.hp, c.name).toBeGreaterThan(0);
      expect(c.stats.ac, c.name).toBeGreaterThan(5);
      expect(c.stats.saves, c.name).toBeTruthy();
      expect(c.stats.abilities, c.name).toBeTruthy();
      expect((c.stats as unknown as Record<string, unknown>)['fort'], c.name).toBe(c.stats.saves.fort);
    }
  });

  it('keeps existing card ids and links every translated card to its original', () => {
    const originals = new Map(cards.filter((card) => card.lang === 'en').map((card) => [card.id, card]));
    expect(originals.get('pf2e-cave-bear')?.source?.title).toBe('Pathfinder Monster Core');
    expect(cards.filter((card) => card.lang === 'ru')).toHaveLength(originals.size);
    for (const card of cards.filter((card) => card.lang === 'ru')) {
      expect(card.origin?.relation, card.name).toBe('translation');
      expect(originals.get(card.origin!.id)?.source?.title, card.name).toBe(card.source?.title);
    }
    const npc = [...originals.values()].find((card) => card.source?.title === 'Pathfinder NPC Core');
    expect(npc).toMatchObject({ kind: 'npc', side: 'neutral' });
    expect([...new Set(cards.map((card) => card.source?.title))]).toEqual([
      'Pathfinder Monster Core', 'Pathfinder Monster Core 2', 'Pathfinder NPC Core', 'Pathfinder Howl of the Wild',
    ]);
  });

  it('shows class features and hazards in both languages with localized fields', () => {
    const definitionIds = new Set(pack.entryTypes?.map((t) => t.id));
    const key = (entry: BuiltinBook['entries'][number]) => `${entry.type}/${entry.en ?? entry.title}`;
    expect(ru.entries.map(key).sort()).toEqual(book.entries.map(key).sort());
    for (const type of ['pf2e-class-feature', 'pf2e-hazard']) {
      expect(definitionIds.has(type)).toBe(true);
      expect(book.entries.filter((entry) => entry.type === type).length).toBeGreaterThan(30);
    }
    const latch = ru.entries.find((entry) => entry.en === 'Electric Latch Rune');
    expect(latch).toMatchObject({ type: 'pf2e-hazard', fields: { level: 3, complexity: 'Простая', stealth: expect.stringContaining('КС 20') } });
    for (const entry of [...book.entries, ...ru.entries].filter((e) => e.type === 'pf2e-hazard')) {
      const source = entry.fields['source'];
      expect(isEntrySourceUrl(source), entry.title).toBe(true);
      expect(source).toMatch(/^https:\/\/github\.com\/foundryvtt\/pf2e\/blob\/[0-9a-f]{40}\/packs\/pf2e\//);
    }
    expect(latch?.body).not.toContain('Electrocution');
    expect(ru.entries.find((entry) => entry.en === 'Human' && entry.type === 'pf2e-ancestry')?.fields['size']).toBe('Средний');
  });

  it('uses the v8 complex hazard modifiers in both languages and keeps simple hazards out of initiative', () => {
    for (const compendium of [book, ru]) {
      const byName = (name: string) => compendium.entries.find((e) => (e.en ?? e.title) === name)!;
      const pillar = byName('Spinning Blade Pillar');
      const path = `srd:pf2e/pf2e-hazard/${pillar.title}`;
      expect(packCombatant(pack, pillar, path)).toMatchObject({
        name: pillar.title, bonus: 11, maxHp: 48, ac: 21, entry: { path, title: pillar.title, rank: 4 },
      });
      expect(packCombatant(pack, byName('Quicksand'), path)).toMatchObject({ bonus: 12, maxHp: null, ac: null });
      expect(packCombatant(pack, byName('Electric Latch Rune'), path)).toBeNull();
      expect(packCombatant(pack, { ...pillar, fields: { ...pillar.fields, stealth: 'DC 21 (trained)' } }, path)).toBeNull();
    }
  });

  it('rolls a complex hazard, tracks damage and retains its entry in a prepared fight', () => {
    const pillar = book.entries.find((e) => e.title === 'Spinning Blade Pillar')!;
    const path = 'Compendium/Spinning Blade Pillar.md';
    const renamed = 'Compendium/Spinner.md';
    const c = packCombatant(pack, pillar, path)!;
    let s = run(initiative, initiative.initialState, 'add', { c });
    const id = s.combatants[0]!.id;
    expect(s.combatants[0]).toMatchObject({ init: null, hp: 48, side: 'enemy' });
    s = run(initiative, s, 'rollOne', { id, system: 'pf2e' });
    expect(s.combatants[0]!.init).toBeGreaterThanOrEqual(12);
    expect(s.combatants[0]!.init).toBeLessThanOrEqual(31);
    s = run(initiative, s, 'changeHp', { id, amount: -48 });
    expect(defeated(s.combatants[0]!)).toBe(true);

    s = run(initiative, s, 'createEncounter', { id: 'trap', name: 'Trap', adventure: null, fromFight: true });
    s = run(initiative, s, 'moveEntry', { from: path, to: renamed });
    const expected = { bonus: 11, entry: { path: renamed, title: pillar.title, rank: 4 } };
    expect(s.combatants[0]).toMatchObject(expected);
    expect(s.encounters[0]!.combatants[0]).toMatchObject({ ...expected, hp: 48, init: null });
    s = run(initiative, s, 'startEncounter', { id: 'trap', replace: true });
    expect(s.combatants[0]).toMatchObject({ ...expected, hp: 48, init: null });
  });

  it('the conditions of the tracker are in the compendium', () => {
    for (const c of CONDITIONS) expect(titles.has(c), c).toBe(true);
  });

  it('every [[link]] leads to an entry of the book; no markup of Foundry is left', () => {
    const texts = [...book.entries.map((e) => e.body), ...cards.flatMap((c) => [...c.stats.interaction, ...c.stats.defensive, ...c.stats.offensive].map((f) => f.text))];
    for (const t of texts) {
      for (const m of t.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) expect(titles.has(m[1]!), m[1]).toBe(true);
      expect(t).not.toMatch(/@\w+\[|\[\[\/|<[a-z]+[ >]/);
    }
  });
});

describe('books: an entry is found by its type and title', () => {
  for (const dir of fs.readdirSync('content').filter((d) => fs.existsSync(`content/${d}/compendium`)))
    for (const f of fs.readdirSync(`content/${dir}/compendium`))
      it(`${dir}/${f} has no two entries of one title`, () => {
        const b = JSON.parse(fs.readFileSync(`content/${dir}/compendium/${f}`, 'utf8')) as BuiltinBook;
        const keys = b.entries.map((e) => `${e.type}/${e.title}`);
        expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
      });
});

describe('Pathbuilder 2e import', () => {
  // As Pathbuilder exports: attribute scores, proficiency bonuses without the level.
  const exp = {
    success: true,
    build: {
      name: 'Anya', class: 'Summoner', level: 2, ancestry: 'Human', heritage: 'Versatile Human', background: 'Feral Child', keyability: 'cha', size: 2,
      languages: ['Common', 'Fey'],
      abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 14, cha: 16 },
      attributes: { ancestryhp: 8, classhp: 10, bonushp: 0, bonushpPerLevel: 0, speed: 25, speedBonus: 5 },
      proficiencies: { classDC: 2, perception: 2, fortitude: 4, reflex: 2, will: 4, acrobatics: 2, arcana: 0, nature: 2 },
      lores: [['Wilderness', 2]],
      feats: [['Forager', null, 'Awarded Feat', 1], ['Fleet', null, 'General Feat', 1]],
      weapons: [{ name: 'Dagger', display: 'Dagger', die: 'd4', damageBonus: 0, damageType: 'P', attack: 4, str: '' }, { name: 'Shortbow', display: 'Shortbow', die: 'd6', damageBonus: 0, damageType: 'P', attack: 5, str: 'striking' }],
      armor: [{ name: "Explorer's Clothing", display: "Explorer's Clothing", worn: true }],
      equipment: [['Backpack', 1], ['Chalk', 10]],
      money: { gp: 15 },
      acTotal: { acTotal: 14 },
      spellCasters: [{ name: 'Summoner', magicTradition: 'primal', spellcastingType: 'spontaneous', ability: 'cha', proficiency: 2, perDay: [5, 1], spells: [{ spellLevel: 0, list: ['Needle Darts'] }, { spellLevel: 1, list: ['Animal Allies'] }] }],
    },
  };

  it('is known by its shape, a character of Pathfinder in English', () => {
    expect(pathbuilderImporter.detect(exp)).toBe(true);
    expect(pathbuilderImporter.detect({ jsonType: 'character', data: '{}' })).toBe(false);
    expect(pathbuilderImporter.read(exp, {})).toMatchObject({ name: 'Anya', system: 'pf2e', lang: 'en' });
  });

  it('counts the totals by the rules: proficiency + level when trained + the modifier', () => {
    const c = fromPathbuilder(exp);
    expect(c.sheet).toBe('pf2e-character');
    expect(c.abilities).toMatchObject({ con: 2, dex: 1, wis: 2, cha: 3 });
    expect(c.hp).toBe(8 + (10 + 2) * 2);
    expect(c.perception).toBe(2 + 2 + 2);
    expect(c.saves).toEqual({ fort: 4 + 2 + 2, ref: 2 + 2 + 1, will: 4 + 2 + 2 });
    expect(c.classDC).toBe(10 + 2 + 2 + 3);
    expect(c.speed).toBe(30);
    expect(c.skills.find((s) => s.name === 'Acrobatics')).toEqual({ name: 'Acrobatics', mod: 5, rank: 1 });
    expect(c.skills.find((s) => s.name === 'Arcana')).toEqual({ name: 'Arcana', mod: 0, rank: 0 });
    expect(c.skills.find((s) => s.name === 'Wilderness Lore')?.mod).toBe(4);
    expect(c.strikes.map((s) => [s.name, s.ranged, s.bonus, s.damage])).toEqual([['Dagger', false, 4, '{1d4} piercing'], ['Shortbow', true, 5, '{2d6} piercing']]);
    expect(c.spellcasting[0]).toMatchObject({ dc: 17, attack: 7, ranks: [{ rank: 1, slots: 1, spells: ['Animal Allies'] }, { rank: 0, spells: ['Needle Darts'] }] });
    expect(c.feats.map((f) => f.name)).toEqual(['Forager', 'Fleet']);
    expect(c.equipment).toEqual(["Explorer's Clothing", 'Backpack', 'Chalk ×10']);
    expect(c.money.gp).toBe(15);
  });

  it('marks at the table: slots by rank without innate spells, Focus Points, hit points up to the card', () => {
    const more = { ...exp, build: { ...exp.build, focusPoints: 1, spellCasters: [...exp.build.spellCasters, { name: 'Elf', innate: true, perDay: [0, 1], spells: [{ spellLevel: 1, list: ['Fear'] }] }] } };
    expect(tableFields(more)).toEqual({ hero: 1, slot1_max: 1, focus_max: 1 });
    expect(tableFields({ nope: 1 })).toEqual({});
    const pack = validatePack(JSON.parse(fs.readFileSync('content/pf2e-core/system/pf2e.json', 'utf8'))) as SystemPack;
    const stats = pathbuilderImporter.read(more, {}).stats as Record<string, unknown>;
    const r = packResources(pack, stats as never, 'character');
    expect(r.limits).toEqual({ hp: 8 + (10 + 2) * 2, hero: 3, focus: 1, slot1: 1 });
    expect(r.resets).toEqual({ daily: ['slot1', 'focus'], refocus: ['focus'], session: ['hero'] });
    // A creature's stat block has no table.
    expect(packResources(pack, stats as never, 'monster').limits).toEqual({});
  });
});
