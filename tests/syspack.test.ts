// System packs (shared/syspack.ts): checking a pack from a stranger, formulas over a card's fields, the rolls.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { threatByHeroes, threatOfRaw } from '../src/shared/threat';
import { describe, expect, it } from 'vitest';
import { cellDice, cellText, tabsOf, entryLine, filterMatches, filterValues, groupOfEntry, lineGroups, signedNum, type FieldDef, blankStats, evalFormula, fieldMap, formulaProblems, slotGroups, packCombat, packSubtitle, parseFormula, entriesFromMarkdown, pushPool, rollPack, tweakPool, validatePack, addMarks, boxMark, clickMarks, heavyOf, insideTracks, pairFields, trackerCells, type RollWords, type SystemPack } from '../src/shared/syspack';

const words: RollWords = { success: 'Success', failure: 'Failure', successes: (n) => `${n} successes`, critical: 'Critical' };
// Dice that fall as told, in order.
const fixed = (...faces: number[]) => {
  let i = 0;
  return () => faces[i++ % faces.length]!;
};

const raw = {
  scryingGlass: 'system',
  version: 1,
  id: 'test-sys',
  title: { en: 'Test', ru: 'Тест' },
  subtitle: '{role} · {tier}',
  sections: [
    {
      id: 'main',
      title: 'Main',
      fields: [
        { key: 'role', type: 'text', title: 'Role' },
        { key: 'tier', type: 'select', title: 'Tier', options: ['Minion', { en: 'Boss', ru: 'Босс' }] },
        { key: 'str', type: 'number', title: 'STR', min: 1, roll: { type: 'd20', bonus: 'floor((str - 10) / 2)' } },
        { key: 'mod', type: 'formula', title: 'Mod', formula: 'floor((str - 10) / 2)' },
        { key: 'agility', type: 'dots', title: 'Agility', max: 5, roll: { type: 'pool', sides: 6, count: 'agility + gear', success: 6, push: true } },
        { key: 'gear', type: 'number', title: 'Gear' },
        { key: 'stress', type: 'track', title: 'Stress', boxes: 'agility' },
        { key: 'hp', type: 'number', title: 'HP' },
        { key: 'skills', type: 'list', title: 'Skills', columns: [{ key: 'name', type: 'text', title: 'Skill' }, { key: 'level', type: 'number', title: 'Level' }], roll: { type: 'under', sides: 100, target: 'row.level', levels: [{ title: 'Hard', divide: 2 }, { title: 'Extreme', divide: 5 }] } },
      ],
    },
    { id: 'gm', title: 'GM', kinds: ['monster'], fields: [{ key: 'notes', type: 'textarea', title: 'Notes', bogus: 1 }] },
  ],
  tracker: { init: { type: 'roll', dice: '1d20', bonus: 'mod' }, hp: 'hp', cells: ['stress', 'gear', 'nope'], conditions: { list: ['Broken'], free: true } },
  evil: 'function(){}',
};

describe('system packs', () => {
  it('takes a good pack and only what it knows', () => {
    const p = validatePack(raw) as SystemPack;
    expect(typeof p).toBe('object');
    expect(p).not.toHaveProperty('evil');
    expect(p.sections[1]!.fields[0]).not.toHaveProperty('bogus');
    expect(p.tracker.cells).toEqual(['stress', 'gear']);
    expect(p.tracker.init).toEqual({ type: 'roll', dice: '1d20', bonus: 'mod' });
  });

  it('keeps what the system gives (about) — the sample packs have it', () => {
    expect((validatePack({ ...raw, about: { en: 'Dice', ru: 'Кубы' } }) as SystemPack).about).toEqual({ en: 'Dice', ru: 'Кубы' });
    for (const id of ['fate-core', 'mausritter', 'fitd']) {
      const pack = validatePack(JSON.parse(fs.readFileSync(path.join('content', id, 'system', `${id}.json`), 'utf8'))) as SystemPack;
      expect(pack.about).toHaveProperty('ru');
    }
  });

  it('refuses broken packs', () => {
    expect(validatePack({ ...raw, scryingGlass: 'adventure' })).toBe('not-a-pack');
    expect(validatePack({ ...raw, id: 'Bad Id' })).toBe('id');
    const dup = { ...raw, sections: [raw.sections[0], { id: 'b', title: 'B', fields: [{ key: 'str', type: 'number', title: 'x' }] }] };
    expect(validatePack(dup)).toBe('duplicate:str');
    const code = { ...raw, sections: [{ id: 'a', title: 'A', fields: [{ key: 'x', type: 'formula', title: 'X', formula: 'process.exit()' }] }] };
    expect(validatePack(code)).toBe('field:x');
  });

  it('formulas: arithmetic, functions, fields of every kind, rows', () => {
    const p = validatePack(raw) as SystemPack;
    const stats = { str: 15, tier: 1, agility: 3, gear: 2, stress: 2 };
    expect(evalFormula(p, stats, 'floor((str - 10) / 2)')).toBe(2);
    expect(evalFormula(p, stats, 'mod * 2 + max(1, agility, 7) - -1')).toBe(12);
    expect(evalFormula(p, stats, 'tier')).toBe(2);
    expect(evalFormula(p, stats, 'stress')).toBe(2);
    expect(evalFormula(p, stats, 'row.level / 2', { level: 60 })).toBe(30);
    expect(evalFormula(p, stats, 'unknown + 1')).toBe(1);
    expect(parseFormula('alert(1)')).toBeNull();
    expect(parseFormula('1 +')).toBeNull();
    expect(parseFormula('this.constructor')).toBeNull();
  });

  it('finds formulas that name unknown fields or do not parse', () => {
    const p = validatePack(raw) as SystemPack;
    expect(formulaProblems(p)).toEqual([]);
    const bad = { ...p, rank: 'strength + 1', sections: [{ ...p.sections[0]!, fields: [...p.sections[0]!.fields, { key: 'broken', type: 'formula' as const, title: 'B', formula: '1 +' }] }] };
    expect(formulaProblems(bad)).toEqual([
      { where: 'rank', text: 'strength + 1', unknown: ['strength'], broken: false },
      { where: 'broken', text: '1 +', unknown: [], broken: true },
    ]);
  });

  it('cards: blank stats, the subtitle, what the tracker takes', () => {
    const p = validatePack(raw) as SystemPack;
    expect(blankStats(p, 'character')).toEqual({ str: 1, agility: 0, gear: 0, stress: 0, hp: 0, skills: [] });
    expect(blankStats(p, 'monster')).toHaveProperty('str');
    expect(packSubtitle(p, { role: 'Pilot', tier: 1 }, 'ru')).toBe('Pilot · Босс');
    expect(packSubtitle(p, { tier: 0 }, 'en')).toBe('Minion');
    expect(packCombat(p, { str: 14, agility: 4, gear: 1, hp: 9 })).toEqual({ hp: 9, ac: null, initiative: 2, stress: [{ id: 'stress', boxes: 4 }], attrs: [{ id: 'gear', value: 1 }] });
  });

  it('rolls: d20, under with levels, bands, pools with push, fate, sums, exploding dice', () => {
    const p = validatePack(raw) as SystemPack;
    const v = (stats: Record<string, unknown>, row?: Record<string, unknown>) => (f: string) => evalFormula(p, stats, f, row);
    expect(rollPack({ type: 'd20', bonus: 'mod' }, v({ str: 16 }), 'en', words, fixed(12))).toMatchObject({ total: 15, tone: 'none' });
    expect(rollPack({ type: 'd20', bonus: '0' }, v({}), 'en', words, fixed(3, 20), 'advantage')).toMatchObject({ total: 20, outcome: 'Critical' });

    const under = p.sections[0]!.fields.find((f) => f.key === 'skills')!.roll!;
    expect(rollPack(under, v({}, { level: 60 }), 'en', words, fixed(11))).toMatchObject({ outcome: 'Extreme', tone: 'good' });
    expect(rollPack(under, v({}, { level: 60 }), 'en', words, fixed(25))).toMatchObject({ outcome: 'Hard' });
    expect(rollPack(under, v({}, { level: 60 }), 'en', words, fixed(55))).toMatchObject({ outcome: 'Success' });
    expect(rollPack(under, v({}, { level: 60 }), 'en', words, fixed(70))).toMatchObject({ outcome: 'Failure', tone: 'bad' });

    const pbta = { type: 'bands' as const, dice: '2d6', bonus: '1', bands: [{ min: 10, title: 'Strong hit' }, { min: 7, title: 'Weak hit' }, { min: -99, title: 'Miss' }] };
    expect(rollPack(pbta, v({}), 'en', words, fixed(4, 4))).toMatchObject({ total: 9, outcome: 'Weak hit', tone: 'partial' });
    expect(rollPack(pbta, v({}), 'en', words, fixed(6, 6))).toMatchObject({ outcome: 'Strong hit', tone: 'good' });
    expect(rollPack(pbta, v({}), 'en', words, fixed(1, 2))).toMatchObject({ outcome: 'Miss', tone: 'bad' });

    const pool = p.sections[0]!.fields.find((f) => f.key === 'agility')!.roll!;
    const r = rollPack(pool, v({ agility: 3, gear: 1 }), 'en', words, fixed(6, 2, 3, 1));
    expect(r).toMatchObject({ total: 1, outcome: '1 successes', push: { dice: [6, 2, 3, 1] } });
    const pushed = pushPool(r.push!, words, fixed(6, 6, 4));
    expect(pushed).toMatchObject({ total: 3, dice: [[6], [6, 6, 4]] });

    const fitd = { type: 'pool' as const, sides: 6, count: '0', best: true };
    expect(rollPack(fitd, v({}), 'en', words, fixed(6, 2))).toMatchObject({ total: 2, tone: 'bad' });
    expect(rollPack({ ...fitd, count: '2' }, v({}), 'en', words, fixed(6, 6))).toMatchObject({ total: 6, outcome: 'Critical' });

    expect(rollPack({ type: 'fate', bonus: '2' }, v({}), 'en', words, fixed(3, 3, 1, 2))).toMatchObject({ total: 3, dice: [[1, 1, -1, 0]] });
    expect(rollPack({ type: 'sum', dice: '2d6+1', bonus: 'gear' }, v({ gear: 2 }), 'en', words, fixed(3, 4))).toMatchObject({ total: 10 });
    // A d6 that aces twice, against a wild d6 of 4.
    expect(rollPack({ type: 'explode', sides: '6', wild: 6 }, v({}), 'en', words, fixed(6, 6, 2, 4))).toMatchObject({ total: 14, dice: [[6, 6, 2], [4]] });
  });
});

describe('Year Zero, degrees of success, valued conditions', () => {
  const yzWords: RollWords = { ...words, bane: (k, n) => `${n} ${k}`, panic: 'Panic' };
  const v = () => (f: string) => Number(f) || (f === 'str' ? 3 : f === 'skill' ? 2 : f === 'gear' ? 1 : 0);
  const spec = {
    type: 'pool' as const, sides: 6, count: 'str', success: 6, push: true, kind: 'base' as const, pushStress: true,
    groups: [{ kind: 'skill' as const, count: 'skill' }, { kind: 'gear' as const, count: 'gear' }],
  };

  it('a pack keeps what it knows of the new rolls and the tracker', () => {
    const p = validatePack({
      ...raw,
      sections: [{ id: 'm', title: 'M', fields: [
        { key: 'str', type: 'number', title: 'Str', roll: { ...spec, groups: [...spec.groups, { kind: 'artifact', count: '1', sides: 10 }, { kind: 'evil', count: '1' }], ask: true } },
        { key: 'skill', type: 'number', title: 'Skill', roll: { type: 'd20', bonus: 'skill', degrees: 'four' } },
        { key: 'gear', type: 'number', title: 'Gear' },
      ] }],
      tracker: { init: { type: 'none' }, conditions: { list: ['Frightened', 'Prone'], valued: ['Frightened'] } },
    }) as SystemPack;
    const roll = p.sections[0]!.fields[0]!.roll!;
    expect(roll).toMatchObject({ kind: 'base', pushStress: true, ask: true });
    expect(roll.type === 'pool' && roll.groups).toEqual([{ kind: 'skill', count: 'skill' }, { kind: 'gear', count: 'gear' }, { kind: 'artifact', count: '1', sides: 10 }]);
    expect(p.sections[0]!.fields[1]!.roll).toMatchObject({ degrees: 'four' });
    expect(p.tracker.conditions?.valued).toEqual(['Frightened']);
  });

  it('dice by kind: successes, banes on the attribute and the gear, a push keeps them and adds a stress die', () => {
    // base 3: 6 1 3; skill 2: 1 5; gear 1: 1
    const r = rollPack(spec, v(), 'en', yzWords, fixed(6, 1, 3, 1, 5, 1));
    expect(r).toMatchObject({ total: 1, outcome: '1 successes · 1 base · 1 gear', tone: 'good', dice: [[6, 1, 3], [1, 5], [1]] });
    // The push: 6 and the banes stay; 3, the skill 1 and 5 roll again; a stress die is added.
    const pushed = pushPool(r.push!, yzWords, fixed(6, 2, 4, 1));
    expect(pushed.dice).toEqual([[6, 1, 6], [2, 4], [1], [1]]);
    expect(pushed).toMatchObject({ total: 2, tone: 'bad' });
    expect(pushed.outcome).toContain('Panic');
  });

  it('artifact dice give more successes on high faces', () => {
    const art = { type: 'pool' as const, sides: 6, count: '0', success: 6, kind: 'base' as const, groups: [{ kind: 'artifact' as const, count: '3', sides: 12 }] };
    expect(rollPack(art, v(), 'en', yzWords, fixed(12, 9, 5)).total).toBe(4 + 2);
  });

  it('a d20 roll with degrees is ready to be judged against a DC', () => {
    expect(rollPack({ type: 'd20', bonus: '5', degrees: 'four' }, v(), 'en', words, fixed(14))).toMatchObject({ total: 19, dc: { natural: 14, degrees: 'four' } });
    expect(rollPack({ type: 'd20', bonus: '5' }, v(), 'en', words, fixed(14))).not.toHaveProperty('dc');
  });
});

describe('format extensions for Fate and Mausritter', () => {
  const pack = validatePack({
    scryingGlass: 'system',
    version: 1,
    id: 'ext-test',
    title: 'Ext',
    sections: [
      {
        id: 'main',
        title: 'Main',
        fields: [
          { key: 'fight', type: 'number', title: 'Fight', hideZero: true, roll: { type: 'fate', bonus: 'fight', labels: [{ min: 1, title: 'Average' }, { min: 3, title: 'Good' }, { min: -99, title: 'Mediocre' }] } },
          { key: 'str', type: 'number', title: 'STR', roll: { type: 'under', sides: 20, target: 'str' } },
          { key: 'attacks', type: 'list', title: 'Attacks', columns: [{ key: 'name', type: 'text', title: 'Name' }, { key: 'dice', type: 'dice', title: 'Dice' }], roll: { type: 'sum', dice: 'row.dice' } },
          { key: 'inventory', type: 'slots', title: 'Inventory', slots: [{ title: 'Paws', count: 2 }, { title: 'Pack', count: 6 }] },
          { key: 'mild', type: 'text', title: 'Mild' },
        ],
      },
    ],
    tracker: { init: { type: 'value', value: 'fight' }, cells: ['mild', 'str'] },
  }) as SystemPack;

  it('takes the new parts', () => {
    expect(typeof pack).toBe('object');
    const f = fieldMap(pack);
    expect(f.get('fight')).toMatchObject({ hideZero: true, roll: { labels: [{ min: 3 }, { min: 1 }, { min: -99 }] } });
    expect(f.get('inventory')?.slots).toEqual([{ title: 'Paws', count: 2 }, { title: 'Pack', count: 6 }]);
    expect(f.get('attacks')?.roll).toEqual({ type: 'sum', dice: 'row.dice' });
    expect(blankStats(pack, 'character')).toMatchObject({ inventory: [] });
  });

  it('names a total, rolls under with advantage, takes dice from a row', () => {
    const v = (stats: Record<string, unknown>) => (f: string) => evalFormula(pack, stats, f);
    const fate = fieldMap(pack).get('fight')!.roll!;
    expect(rollPack(fate, v({ fight: 2 }), 'en', words, fixed(3, 2, 2, 2))).toMatchObject({ total: 3, outcome: 'Good' });
    expect(rollPack(fate, v({ fight: 0 }), 'en', words, fixed(1, 1, 2, 2))).toMatchObject({ total: -2, outcome: 'Mediocre' });
    const save = fieldMap(pack).get('str')!.roll!;
    expect(rollPack(save, v({ str: 9 }), 'en', words, fixed(15, 4), 'advantage')).toMatchObject({ total: 4, tone: 'good' });
    expect(rollPack(save, v({ str: 9 }), 'en', words, fixed(15, 4), 'disadvantage')).toMatchObject({ total: 15, tone: 'bad' });
    const hit = fieldMap(pack).get('attacks')!.roll!;
    expect(rollPack(hit, v({}), 'en', words, fixed(7), 'normal', { name: 'Needle', dice: 'd6/d8' })).toMatchObject({ total: 7, note: '1d6' });
    expect(rollPack(hit, v({}), 'en', words, fixed(3, 4), 'normal', { name: 'Claws', dice: '2d4' })).toMatchObject({ total: 7 });
  });

  it('slots: cells by group with their places; text cells stay out of the numbers', () => {
    const groups = slotGroups(fieldMap(pack).get('inventory')!, [{ name: 'Sword' }, { name: '' }, { name: 'Torch', usage: 2 }]);
    expect(groups.map((g) => g.cells.length)).toEqual([2, 6]);
    expect(groups[1]!.cells[0]).toEqual({ i: 2, slot: { name: 'Torch', usage: 2 } });
    expect(packCombat(pack, { fight: 2, str: 9, mild: 'Bruised' })).toMatchObject({ initiative: 2, attrs: [{ id: 'str', value: 9 }] });
  });
});

describe('sample system packs', () => {
  const root = path.join(__dirname, '..');
  const samples = fs.readdirSync(path.join(root, 'samples/systems')).filter((f) => f.endsWith('.json')).map((f) => path.join('samples/systems', f));
  const packaged = fs.readdirSync(path.join(root, 'content')).flatMap((d) => {
    const dir = path.join(root, 'content', d, 'system');
    return fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => path.join('content', d, 'system', f)) : [];
  });
  const files = [...samples, ...packaged];

  it.each(files)('%s is a valid pack whose formulas name its own fields', (file) => {
    const raw = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    const p = validatePack(raw);
    expect(typeof p === 'string' ? p : 'ok').toBe('ok');
    const pack = p as SystemPack;
    const keys = fieldMap(pack);
    expect(pack.id).toBe(path.basename(file, '.json'));
    // Nothing the file has was dropped by the check (same number of fields).
    expect(keys.size).toBe(raw.sections.reduce((n: number, s: { fields: unknown[] }) => n + s.fields.length, 0));
    expect(formulaProblems(pack)).toEqual([]);
    for (const k of [pack.tracker.hp, ...(pack.tracker.cells ?? [])]) if (k) expect(keys.has(k), k).toBe(true);
  });
});

describe('pool limits, needed successes and changes after the roll', () => {
  const queue = (faces: number[]) => () => faces.shift() ?? 1;
  const pool = { type: 'pool' as const, sides: 6, count: 'n', success: 6, tweak: true, need: true, max: 15 };

  it('caps the dice and keeps a tally', () => {
    const r = rollPack(pool, () => 20, 'en', words, () => 6);
    expect(r.dice[0]).toHaveLength(15);
    expect(r.need).toBe(true);
    expect(r.tally?.dice).toHaveLength(15);
  });

  it('adds successes, rolls a die again, fives and ones', () => {
    const r = rollPack(pool, () => 4, 'en', words, queue([6, 5, 1, 2]));
    expect(r.total).toBe(1);
    const plus = tweakPool(r.tally!, { plus: 1 }, words, queue([]));
    expect(plus.total).toBe(2);
    const fives = tweakPool(plus.tally!, { fives: true }, words, queue([]));
    expect(fives.total).toBe(3);
    const die = tweakPool(r.tally!, { die: 3 }, words, queue([6]));
    expect(die.tally!.dice).toEqual([6, 5, 1, 6]);
    expect(die.tally!.rerolled).toBe(1);
    const ones = tweakPool(r.tally!, { ones: true }, words, queue([6]));
    expect(ones.tally!.dice).toEqual([6, 5, 6, 2]);
    const failed = tweakPool(r.tally!, { failed: true }, words, queue([6, 6, 6]));
    expect(failed.total).toBe(4);
    expect(failed.tally!.rerolled).toBe(3);
  });

  it('validates the new fields only where they fit', () => {
    const v = validatePack({
      scryingGlass: 'system', id: 'test-pool', title: 'X', version: 1, release: 1,
      sections: [{ id: 's', title: 'S', fields: [
        { key: 'a', type: 'number', title: 'A', roll: { type: 'pool', sides: 6, count: 'a', success: 6, ask: true, askRange: 99, max: 15, need: true, tweak: true } },
        { key: 'b', type: 'number', title: 'B', roll: { type: 'pool', sides: 6, count: 'b', success: 6, kind: 'base', need: true, tweak: true } },
      ] }],
    });
    const [a, b] = (v as SystemPack).sections[0]!.fields;
    expect(a!.roll).toMatchObject({ askRange: 10, max: 15, need: true, tweak: true });
    expect(b!.roll).not.toHaveProperty('need');
    expect(b!.roll).not.toHaveProperty('tweak');
  });
});

describe('compendium from Markdown', () => {
  it('takes # as groups and ## as entries, a group text as its own entry', () => {
    const md = '# Правила\nО правилах.\n\n## Проверки\nНужна **шестёрка**.\n\n### Сложные\nДве.\n\n## Крафт\n| a | b |\n|---|---|\n\n# Город\n## Парк\nАллеи.\n';
    expect(entriesFromMarkdown(md)).toEqual([
      { title: 'Правила', category: 'Правила', text: 'О правилах.' },
      { title: 'Проверки', category: 'Правила', text: 'Нужна **шестёрка**.\n\n### Сложные\nДве.' },
      { title: 'Крафт', category: 'Правила', text: '| a | b |\n|---|---|' },
      { title: 'Парк', category: 'Город', text: 'Аллеи.' },
    ]);
  });
  it('takes # as entries when there are no ##', () => {
    expect(entriesFromMarkdown('intro\n# One\nA\n# Two\r\nB')).toEqual([
      { title: 'One', text: 'A' },
      { title: 'Two', text: 'B' },
    ]);
  });
});

describe('a formula in words', () => {
  const words = {
    atMost: (x: string, n: string) => `${x}, at most ${n}`,
    atLeast: (x: string, n: string) => `${x}, at least ${n}`,
    least: (xs: string[]) => `least of ${xs.join(', ')}`,
    most: (xs: string[]) => `most of ${xs.join(', ')}`,
    floor: (x: string) => `${x}, down`,
    ceil: (x: string) => `${x}, up`,
    round: (x: string) => `${x}, rounded`,
    abs: (x: string) => `|${x}|`,
  };
  const names: Record<string, string> = { body: 'Body', str: 'Strength', deb: 'Debuffs', a: 'A', b: 'B' };
  it('says keys as names and functions as rules', async () => {
    const { readFormula } = await import('../src/shared/syspack');
    expect(readFormula('min(15, max(0, body + str - deb - floor((a + b) / 2)))', (k) => names[k] ?? k, words)).toBe(
      'Body + Strength − Debuffs − ((A + B) ÷ 2, down), at least 0, at most 15',
    );
    expect(readFormula('a - (b + 1)', (k) => names[k] ?? k, words)).toBe('A − (B + 1)');
    expect(readFormula('(a + b) * 2', (k) => names[k] ?? k, words)).toBe('(A + B) × 2');
    expect(readFormula('min(a, b)', (k) => names[k] ?? k, words)).toBe('least of A, B');
    expect(readFormula('a +', (k) => k, words)).toBe(null);
  });
});

describe('templates of the builder', () => {
  it('give valid packs whose formulas read', async () => {
    const { TEMPLATES, fromTemplate } = await import('../src/modules/tools/syspack/templates');
    for (const id of TEMPLATES) {
      const p = fromTemplate(id, `test-${id}`, 'Test');
      const v = validatePack(JSON.parse(JSON.stringify(p)));
      expect(typeof v, id).toBe('object');
      expect(formulaProblems(v as SystemPack), id).toEqual([]);
      // Nothing of a template is dropped by the check (all of it is known).
      expect((v as SystemPack).sections.flatMap((s) => s.fields).length, id).toBe(p.sections.flatMap((s) => s.fields).length);
    }
  });
});

describe('a formula with the titles of the fields', () => {
  it('shows keys as [titles] and reads them back', async () => {
    const { formulaLabels, formulaToText, formulaFromText } = await import('../src/shared/syspack');
    const labels = formulaLabels({ body: 'Тело', strength: 'Сила', body_slot: 'Тело', debuffs: 'Дебафов из 5', 'row.dice': 'Кубы' });
    expect(labels['body']).toBe('Тело (body)');
    expect(labels['debuffs']).toBe('Дебафов из 5');
    // Of two «Тело» only one has a number: it keeps the title.
    const numeric = formulaLabels({ body: 'Тело', body_slot: 'Тело' }, ['body']);
    expect(numeric).toEqual({ body: 'Тело', body_slot: 'Тело (body_slot)' });
    const f = 'min(15, max(0, body + strength - debuffs - floor((body_slot) / 2))) * row.dice';
    const text = formulaToText(f, labels);
    expect(text).toBe('min(15, max(0, [Тело (body)] + [Сила] − [Дебафов из 5] − floor(([Тело (body_slot)]) ÷ 2))) × [Кубы]');
    expect(formulaFromText(text, labels)).toBe(f);
    // A key typed by hand still reads; an unknown title stays as it is.
    expect(formulaFromText('strength + [Ловкость] − 1', labels)).toBe('strength + [Ловкость] - 1');
  });
});

describe('a pool with special dice', () => {
  const pack = validatePack(JSON.parse(fs.readFileSync('samples/systems/blood-pool.json', 'utf8'))) as SystemPack;
  const spec = fieldMap(pack).get('fight')!.roll!;
  const words = { success: 'yes', failure: 'no', successes: (n: number) => `${n} hits`, critical: 'crit' } as RollWords;
  const seq = (...v: number[]) => {
    let i = 0;
    return () => v[i++] ?? 1;
  };
  const go = (dice: number[], hunger: number, fight = dice.length) => rollPack(spec, (k) => (k === 'hunger' ? hunger : k === 'fight' ? fight : 0), 'en', words, seq(...dice));

  it('hunger takes the place of dice, the pool stays the same size', () => {
    const r = go([6, 2, 3, 7], 2);
    expect(r.dice).toEqual([[6, 2], [3, 7]]);
    expect(r.total).toBe(2);
    expect(go([6, 2], 9).dice).toEqual([[], [6, 2]]);
  });

  it('a pair of tens adds two, a third ten is alone; with a marked ten it is said', () => {
    expect(go([10, 10, 10, 1], 0).total).toBe(5);
    const r = go([10, 2, 10], 1);
    expect(r.total).toBe(4);
    expect(r.outcome).toContain('crit');
    expect(r.outcome).toContain('Bloody triumph');
    expect(go([10, 10, 2], 1).outcome).not.toContain('Bloody triumph');
  });

  it('a 1 on a marked die is kept for the failure; a plain 1 says nothing', () => {
    expect(go([2, 1], 1).onFail).toBe('The beast breaks loose');
    expect(go([1, 2], 1).onFail).toBeUndefined();
  });

  it('a push rolls at most three failed plain dice and leaves the marked ones', () => {
    const r = go([2, 3, 4, 5, 7, 1], 1);
    const again = pushPool(r.push!, words, seq(6, 6, 6));
    expect(again.dice).toEqual([[6, 6, 6, 5, 7], [1]]);
    expect(again.total).toBe(4);
    expect(again.onFail).toBe('The beast breaks loose');
  });

  it('a pool takes a second trait from the sections it names', () => {
    expect(spec.type === 'pool' && spec.pair).toEqual(['body', 'charm', 'mind']);
    const strength = fieldMap(pack).get('strength')!.roll!;
    expect(strength.type === 'pool' && pairFields(pack, strength.pair!, 'character').map((f) => f.key)).toEqual(['fight', 'stealth', 'talk', 'lore', 'craft']);
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [{ id: 'm', title: 'M', fields: [{ key: 'a', title: 'A', type: 'dots', max: 5, roll: { type: 'pool', sides: 10, count: 'a', success: 6, pair: ['m', 'no way!'] } }] }] };
    expect(fieldMap(validatePack(raw) as SystemPack).get('a')!.roll).toMatchObject({ pair: ['m'] });
  });

  it('a track of two kinds: heavy marks first, one set of boxes, in the tracker too', () => {
    const health = fieldMap(pack).get('hurt')!;
    expect(heavyOf(pack, health)?.key).toBe('wound');
    expect([...insideTracks(pack)]).toEqual(['wound']);
    expect(trackerCells(pack).map((f) => f.key)).toEqual(['hunger', 'hurt', 'wound', 'strain']);
    const stats = { ...blankStats(pack, 'character'), stamina: 2, hurt: 1, wound: 1 };
    expect(packCombat(pack, stats).stress).toEqual([{ id: 'hunger', boxes: 5 }, { id: 'hurt', boxes: 5, marked: 1 }, { id: 'wound', boxes: 5, marked: 1 }, { id: 'strain', boxes: 2 }]);
    // A track holding itself or another two-kind track is one kind.
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [{ id: 'm', title: 'M', fields: [
      { key: 'a', title: 'A', type: 'track', boxes: 3, heavy: 'b' }, { key: 'b', title: 'B', type: 'track', boxes: 3, heavy: 'c' }, { key: 'c', title: 'C', type: 'track', boxes: 3, heavy: 'c' }, { key: 'd', title: 'D', type: 'track', boxes: 3, heavy: 'nope' },
    ] }] };
    const p = validatePack(raw) as SystemPack;
    const f = fieldMap(p);
    expect(heavyOf(p, f.get('a')!)).toBeUndefined();
    expect(heavyOf(p, f.get('b')!)?.key).toBe('c');
    expect(f.get('c')!.heavy).toBeUndefined();
    expect(heavyOf(p, f.get('d')!)).toBeUndefined();
  });

  it('marks of two kinds: a click and damage past a full track', () => {
    const m = { light: 2, heavy: 1 };
    expect([0, 1, 2, 3].map((i) => boxMark(m, i))).toEqual(['heavy', 'light', 'light', null]);
    // An empty box — light up to it; a light one turns heavy; a heavy one — heavy down to it.
    expect(clickMarks(m, 5, 4)).toEqual({ heavy: 1, light: 4 });
    expect(clickMarks(m, 5, 2)).toEqual({ heavy: 2, light: 1 });
    expect(clickMarks(m, 5, 0)).toEqual({ heavy: 0, light: 2 });
    expect(clickMarks({ light: 0, heavy: 5 }, 5, 2)).toEqual({ heavy: 2, light: 0 });
    // Light past the end turns light marks heavy; all heavy — nothing more fits.
    expect(addMarks({ light: 3, heavy: 1 }, 5, 'light', 3)).toEqual({ light: 2, heavy: 3 });
    expect(addMarks({ light: 4, heavy: 0 }, 4, 'heavy', 1)).toEqual({ light: 3, heavy: 1 });
    expect(addMarks({ light: 0, heavy: 4 }, 4, 'light', 2)).toEqual({ light: 0, heavy: 4 });
    expect(addMarks({ light: 2, heavy: 2 }, 5, 'light', -5)).toEqual({ light: 0, heavy: 2 });
  });

  it('an outcome changes the sheet: a band says what, dice are rolled, nonsense is dropped', () => {
    const rouse = fieldMap(pack).get('rouse')!.roll!;
    expect(rollPack(rouse, () => 0, 'en', words, seq(3)).change).toEqual({ field: 'hunger', by: 1 });
    expect(rollPack(rouse, () => 0, 'en', words, seq(7)).change).toBeUndefined();
    const horror = validatePack(JSON.parse(fs.readFileSync('samples/systems/d100-horror.json', 'utf8'))) as SystemPack;
    const san = fieldMap(horror).get('san')!.roll!;
    expect(rollPack(san, () => 40, 'en', words, seq(90)).change).toEqual({ field: 'san', by: -1 });
    expect(rollPack(san, () => 40, 'en', words, seq(10)).change).toBeUndefined();
    const dice = { type: 'under', sides: 20, target: '10', onFail: { field: 'san', by: '-2d6' } } as const;
    expect(rollPack(dice, () => 10, 'en', words, seq(20, 3, 4)).change).toEqual({ field: 'san', by: -7 });
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [{ id: 'm', title: 'M', fields: [{ key: 'a', title: 'A', type: 'number', roll: { type: 'under', sides: 20, target: 'a', onFail: { field: 'a', by: 'eval()' } } }] }] };
    expect(fieldMap(validatePack(raw) as SystemPack).get('a')!.roll).not.toHaveProperty('onFail');
  });

  it('a section of lines: fields that join go on one line, a long field and chips stand alone', () => {
    const f = (key: string, more: Partial<FieldDef> = {}) => ({ key, title: key, type: 'number', ...more }) as FieldDef;
    const lines = lineGroups([
      f('ac'), f('fort', { join: ';' }), f('ref', { join: ',' }), f('hp'),
      f('text', { type: 'textarea', join: ',' }), f('after', { join: ',' }),
      f('tags', { type: 'tags', chips: true }), f('skills', { type: 'list', join: ',', columns: [{ key: 'name', type: 'text', title: 'n' }] }),
      f('feats', { type: 'list', join: ',', columns: [{ key: 'text', type: 'long', title: 't' }] }),
    ]);
    expect(lines.map((l) => l.map((x) => x.key))).toEqual([['ac', 'fort', 'ref'], ['hp'], ['text'], ['after'], ['tags'], ['skills'], ['feats']]);
    expect(lineGroups([f('hp'), f('dice', { join: '(' })]).map((l) => l.length)).toEqual([2]);
    expect(signedNum(3)).toBe('+3');
    expect(signedNum(-1)).toBe('−1');
    expect(signedNum(0)).toBe('+0');
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [{ id: 'm', title: 'M', view: 'lines', noTitle: true, fields: [
      { key: 'a', title: 'A', type: 'number', join: ';', signed: true, bare: true },
      { key: 'b', title: 'B', type: 'number', join: 'x', chips: true },
      { key: 'c', title: 'C', type: 'tags', chips: true },
      { key: 'd', title: 'D', type: 'list', columns: [{ key: 'n', type: 'number', title: 'N', signed: true }, { key: 't', type: 'long', title: 'T' }, { key: 'o', type: 'text', title: 'O', show: 'note' }] },
    ] }, { id: 'z', title: 'Z', view: 'cards', fields: [] }] };
    const p = validatePack(raw) as SystemPack;
    expect(p.sections[0]).toMatchObject({ view: 'lines', noTitle: true });
    expect(p.sections[1]).not.toHaveProperty('view');
    const m = fieldMap(p);
    expect(m.get('a')).toMatchObject({ join: ';', signed: true, bare: true });
    expect(m.get('b')).not.toHaveProperty('join');
    expect(m.get('b')).not.toHaveProperty('chips');
    expect(m.get('c')?.chips).toBe(true);
    expect(m.get('d')?.columns).toEqual([{ key: 'n', type: 'number', title: 'N', signed: true }, { key: 't', type: 'long', title: 'T' }, { key: 'o', type: 'text', title: 'O', show: 'note' }]);
  });

  it('attacks of a turn and a damage cell: steps add up, nonsense is dropped, dice come out of the text', () => {
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [{ id: 'm', title: 'M', fields: [
      { key: 'hits', title: 'H', type: 'list', rowLines: true, columns: [{ key: 'bonus', type: 'number', title: 'B' }, { key: 'map', type: 'number', title: 'M', show: 'hidden' }, { key: 'dmg', type: 'dice', title: 'D', crit: 'total', show: 'wrong' }],
        roll: { type: 'd20', bonus: 'row.bonus', degrees: 'four', steps: ['0 - row.map', '0 - row.map * 2', '((', 7] } },
    ] }] };
    const p = validatePack(raw) as SystemPack;
    const f = fieldMap(p).get('hits')!;
    expect(f.rowLines).toBe(true);
    expect((f.roll as { steps: string[] }).steps).toEqual(['0 - row.map', '0 - row.map * 2']);
    expect(f.columns![1]!.show).toBe('hidden');
    expect(f.columns![2]).toEqual({ key: 'dmg', type: 'dice', title: 'D', crit: 'total' });
    expect(formulaProblems(p)).toEqual([]);
    const row = { bonus: 17, map: 4 };
    const steps = (f.roll as { steps: string[] }).steps.map((x) => evalFormula(p, {}, `(row.bonus) + (${x})`, row));
    expect(steps).toEqual([13, 9]);
    expect(cellDice('{1d10+1} piercing plus {1d6} fire')).toBe('1d10+1+1d6');
    expect(cellText('{1d10+1} piercing')).toBe('1d10+1 piercing');
    expect(cellDice('2d6+3')).toBe('2d6+3');
    expect(cellDice('see text')).toBe('');
  });

  it('defence in the tracker, a line under an entry, a threat budget: from data', () => {
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', rank: 'lvl', tracker: { defence: 'ac' }, sections: [{ id: 'm', title: 'M', fields: [{ key: 'ac', title: 'AC', type: 'number' }, { key: 'lvl', title: 'L', type: 'number' }] }],
      entryTypes: [{ id: 'x-spell', title: 'Spell', plural: 'Spells', subtitle: 'Spell {rank} · {actions} · {traits}' }],
      threat: { party: 4, xp: { '0': 40, '1': 60, x: 1 }, levels: [{ title: 'Low', base: 60, extra: 20 }, { title: 'No' }], beyond: 'Too much' } };
    const p = validatePack(raw) as SystemPack;
    expect(packCombat(p, { ac: 24 }).ac).toBe(24);
    expect(p.threat).toEqual({ party: 4, xp: { '0': 40, '1': 60 }, levels: [{ title: 'Low', base: 60, extra: 20 }], beyond: 'Too much' });
    expect((validatePack({ ...raw, threat: { party: 4, xp: {}, levels: [] } }) as SystemPack).threat).toBeUndefined();
    const line = (v: Record<string, unknown>) => entryLine(p.entryTypes![0]!.subtitle as string, (k) => v[k]);
    expect(line({ rank: 3, actions: '◆◆', traits: ['fire', 'mental'] })).toBe('Spell 3 · ◆◆ · fire, mental');
    expect(line({ rank: 3 })).toBe('Spell 3');
  });

  it('a threat counted hero by hero, XP from a card', () => {
    const s = threatOfRaw({ party: 4, xpField: 'xp', below: 'Trivial', levels: [{ title: 'Low' }, { title: 'Moderate' }, { title: 'High' }], perHero: [[50, 75, 100], [100, 150, 200]] }, (v: unknown) => (typeof v === 'string' ? v : null))!;
    expect(threatByHeroes(s, 100, [1, 2])).toMatchObject({ level: 0, budgets: [150, 225, 300], next: 150 });
    expect(threatByHeroes(s, 151, [1, 2]).level).toBe(1);
    expect(threatByHeroes(s, 74, [1, 2]).level).toBe('below');
    expect(threatByHeroes(s, 301, [1, 2]).level).toBe('beyond');
    expect(threatByHeroes(s, 100, [99]).budgets).toEqual([100, 150, 200]);
  });

  it('a number left empty counts by its formula, a typed one wins; a table of fields', () => {
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [
      { id: 'm', title: 'M', view: 'grid', grid: { columns: ['Str', 'Dex'], rows: ['Score', 'Save'] }, fields: [
        { key: 'str', title: 'S', type: 'number', default: 10 }, { key: 'dex', title: 'D', type: 'number', default: 14 },
        { key: 'str_save', title: 'SS', type: 'number', auto: 'floor((str - 10) / 2)' }, { key: 'dex_save', title: 'DS', type: 'number', auto: 'floor((dex - 10) / 2) + pb' },
        { key: 'bad', title: 'B', type: 'text', auto: '1' },
      ] },
      { id: 'n', title: 'N', view: 'grid', fields: [{ key: 'pb', title: 'PB', type: 'number' }] },
    ] };
    const p = validatePack(raw) as SystemPack;
    expect(p.sections[0]).toMatchObject({ view: 'grid', grid: { columns: ['Str', 'Dex'], rows: ['Score', 'Save'] } });
    expect(p.sections[1]).not.toHaveProperty('view');
    expect(formulaProblems(p)).toEqual([]);
    expect(fieldMap(p).get('bad')).not.toHaveProperty('auto');
    expect(blankStats(p, 'monster')).not.toHaveProperty('dex_save');
    const stats = { ...blankStats(p, 'monster'), pb: 2 };
    expect(evalFormula(p, stats, 'dex_save')).toBe(4);
    expect(evalFormula(p, { ...stats, dex_save: 9 }, 'dex_save')).toBe(9);
    expect(evalFormula(p, { ...stats, dex_save: 0 }, 'dex_save')).toBe(0);
    const loop = validatePack({ ...raw, sections: [{ id: 'm', title: 'M', fields: [{ key: 'a', title: 'A', type: 'number', auto: 'b' }, { key: 'b', title: 'B', type: 'number', auto: 'a' }] }] }) as SystemPack;
    expect(evalFormula(loop, {}, 'a')).toBe(0);
  });

  it('filters and groups of a list of entries', () => {
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [{ id: 'm', title: 'M', fields: [] }],
      entryTypes: [{ id: 'x-spell', title: 'S', plural: 'Ss', fields: [{ key: 'rank', title: 'R', kind: 'number' }, { key: 'lists', title: 'L', kind: 'list' }, { key: 'ritual', title: 'T', kind: 'bool' }],
        filters: [{ key: 'rank' }, { key: 'lists' }, { key: 'ritual', kind: 'tri' }, { key: 'nope' }], groupBy: { key: 'rank', title: 'Rank {n}', zero: 'Cantrips' } }] };
    const t = (validatePack(raw) as SystemPack).entryTypes![0]!;
    expect(t.filters).toEqual([{ key: 'rank', kind: 'chips' }, { key: 'lists', kind: 'chips' }, { key: 'ritual', kind: 'tri' }]);
    const a = { rank: 10, lists: ['arcane', 'occult'], ritual: true };
    const b = { rank: 2, lists: 'divine, occult' };
    expect(filterValues([a, b], 'rank')).toEqual(['2', '10']);
    expect(filterValues([a, b], 'lists')).toEqual(['arcane', 'divine', 'occult']);
    expect(filterMatches(a, t.filters!, { lists: ['occult', 'x'] })).toBe(true);
    expect(filterMatches(b, t.filters!, { lists: ['arcane'] })).toBe(false);
    expect(filterMatches(b, t.filters!, { lists: ['occult'], ritual: 'yes' })).toBe(false);
    expect(filterMatches(b, t.filters!, { ritual: 'no' })).toBe(true);
    expect(groupOfEntry({ rank: 0 }, t.groupBy!, 'en')).toEqual({ order: 0, title: 'Cantrips' });
    expect(groupOfEntry({ rank: 3 }, t.groupBy!, 'en')).toEqual({ order: 3, title: 'Rank 3' });
  });

  it('tabs of a card and names into links', () => {
    const raw = { scryingGlass: 'system', version: 1, id: 'x-y', title: 'X', tracker: {}, sections: [
      { id: 'a', title: 'A', fields: [{ key: 't', title: 'T', type: 'textarea', links: 'text' }, { key: 'u', title: 'U', type: 'number', links: 'text' }] },
      { id: 'b', title: 'B', tab: { en: 'Skills', ru: 'Навыки' }, fields: [{ key: 'l', title: 'L', type: 'list', columns: [{ key: 'x', type: 'long', title: 'X', links: 'em' }, { key: 'y', type: 'text', title: 'Y', links: 'no' }] }] },
      { id: 'c', title: 'C', tab: 'Gear', fields: [] },
      { id: 'd', title: 'D', tab: { en: 'Skills', ru: 'Навыки' }, fields: [] },
    ] };
    const p = validatePack(raw) as SystemPack;
    const m = fieldMap(p);
    expect(m.get('t')?.links).toBe('text');
    expect(m.get('u')).not.toHaveProperty('links');
    expect(m.get('l')?.columns).toEqual([{ key: 'x', type: 'long', title: 'X', links: 'em' }, { key: 'y', type: 'text', title: 'Y' }]);
    const tabs = tabsOf(p.sections, 'ru');
    expect(tabs.tabs).toEqual(['Навыки', 'Gear']);
    expect(tabs.top.map((s) => s.id)).toEqual(['a']);
    expect(tabs.of('Навыки').map((s) => s.id)).toEqual(['b', 'd']);
  });

  it('its fields and kit are valid: a whole game without code', () => {
    expect(fieldMap(pack).get('hunger')!.live).toBe('both');
    expect(pack.kit!.generators).toHaveLength(1);
    expect(pack.resets![0]!.fields).toEqual(['hurt', 'strain']);
  });
});

it('keeps only safe sheet theme data and accepts packs without a theme', () => {
  const style = JSON.parse(fs.readFileSync('content/midnight-sheet/themes/sheet.json', 'utf8'));
  const read = (sheetTheme: unknown) => (validatePack({ ...raw, sheetTheme }) as SystemPack).sheetTheme;
  expect(read(undefined)).toBeUndefined();
  expect(read({ ...style, css: 'p{}' })).toEqual(style);
  expect(read({ ...style, paper: 'url(https://example.com)' })).toBeUndefined();
  expect(read({ ...style, outline: '<svg/>' })?.outline).toBeUndefined();
  expect(read({ ...style, first: ['harm', 'harm', 'a;b'] })?.first).toEqual(['harm']);
});
