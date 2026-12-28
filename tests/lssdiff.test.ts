import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { setLang } from '../src/shared/i18n';

// Labels are checked in Russian.
beforeAll(() => setLang('ru'));
afterAll(() => setLang('en'));
import type { Dnd5eCharacter } from '../src/systems/dnd5e/character';
import { allIds, characterDiff, isEmptyDiff, lineId, mergeCharacter } from '../src/systems/dnd5e/diff';
import { collectLssSpells, fromLss, lssWanted } from '../src/systems/dnd5e/lss';
import { advancementChanges, applyAdvancement, invalidAdvancementFields, readAdvancement } from '../src/shared/advancement';
import { sheetAdvancement } from '../src/systems/packs';

describe('D&D mobile advancement', () => {
  const fields = sheetAdvancement('dnd5e-2024');

  it('updates multiclass levels, proficiencies and spells without replacing equipment or private notes', () => {
    const before = { ...base, classes: [{ name: 'Плут', level: 4 }], text: { features: 'Первая черта', equipment: 'Кинжал' } };
    const after = {
      ...before, classes: [{ name: 'Плут', level: 4 }, { name: 'Волшебник', level: 1 }],
      skills: { stealth: 2, arcana: 1 }, hpMax: 28,
      spellcasting: { ability: 'int', slots: { 1: 2 }, spells: { 0: 'Свет', 1: 'Щит' } },
      text: { features: 'Новая черта', equipment: 'Чужой предмет' }, notes: [{ title: 'Private', text: 'Hidden' }],
    };
    const changes = advancementChanges(fields, before, after);
    expect(changes.map((c) => c.key)).toEqual(expect.arrayContaining(['classes', 'hpMax', 'skills.arcana', 'skills.perception', 'spellcasting', 'text.features']));
    expect(changes.map((c) => c.key)).not.toContain('text.equipment');
    expect(readAdvancement(changes, fields, before)).toEqual(changes);
    const current = { ...before, text: { ...before.text, equipment: 'Посох' }, notes: [{ title: 'GM', text: 'Keep' }] };
    const applied = applyAdvancement(fields, current, changes);
    expect(applied).toMatchObject({
      classes: after.classes, hpMax: 28, spellcasting: after.spellcasting, text: { equipment: 'Посох', features: 'Новая черта' }, notes: current.notes,
    });
    expect(applied?.['skills']).toEqual({ stealth: 2, arcana: 1 });
    expect(applyAdvancement(fields, { ...current, skills: { ...current.skills, arcana: 2 } }, changes)).toBeNull();
  });

  it('uses the same fields for the 2014 edition and rejects incomplete or forged draft fields', () => {
    expect(sheetAdvancement('dnd5e-2014')).toEqual(fields);
    expect(invalidAdvancementFields(fields, { ...base }, { ...base, classes: [{ name: 'Плут' }] }).map((f) => f.key)).toEqual(['classes']);
    expect(readAdvancement([{ key: 'text.equipment', before: base.text.equipment, after: 'Hidden' }], fields, { ...base })).toBeNull();
    expect(readAdvancement([{ key: 'spellcasting', before: null, after: { ability: 'int', slots: { 10: 1 }, spells: {} } }], fields, { ...base })).toBeNull();
  });

  it('shows the changed spell rank in the review without repeating the other ranks', () => {
    const field = fields.find((field) => field.key === 'spellcasting')!;
    const before = { ability: 'int', slots: { 1: 4, 2: 3 }, spells: { 1: 'Щит', 2: 'Туманный шаг' } };
    const after = { ability: 'int', slots: { ...before.slots, 3: 2 }, spells: { ...before.spells, 3: 'Огненный шар' } };
    expect(field.display!(before, 'ru', after)).toBe('—');
    expect(field.display!(after, 'ru', before)).toBe('3-й уровень · ячеек 2 · Огненный шар');
  });
});

const base: Dnd5eCharacter = {
  classes: [{ name: 'Плут', level: 3 }],
  race: 'Полурослик',
  background: 'Беспризорник',
  alignment: 'хаотично-добрый',
  abilities: { str: 8, dex: 16, con: 14, int: 12, wis: 10, cha: 13 },
  saves: ['dex', 'int'],
  skills: { stealth: 2, perception: 1 },
  ac: 14,
  hpMax: 21,
  speed: 25,
  attacks: [{ name: 'Кинжал', bonus: '+5', damage: '1d4+3' }],
  text: { equipment: '- Кожаный доспех\n- Воровские инструменты' },
};

describe('что изменилось в листе персонажа', () => {
  it('без изменений — пусто', () => {
    expect(isEmptyDiff(characterDiff(base, structuredClone(base)))).toBe(true);
  });

  it('значения: было → стало; уровень, характеристики, хиты', () => {
    const next = { ...structuredClone(base), classes: [{ name: 'Плут', level: 4 }], abilities: { ...base.abilities, dex: 18 }, hpMax: 27 };
    const d = characterDiff(base, next);
    expect(d.changes.map(({ label, before, after }) => ({ label, before, after }))).toEqual(
      expect.arrayContaining([
        { label: 'Класс и уровень', before: 'Плут 3', after: 'Плут 4' },
        { label: 'ЛОВ', before: '16', after: '18' },
        { label: 'Хиты', before: '21', after: '27' },
      ])
    );
  });

  it('списки: что добавилось и что пропало; разметка списков не считается изменением', () => {
    const next: Dnd5eCharacter = {
      ...structuredClone(base),
      skills: { stealth: 1, acrobatics: 1, perception: 1 },
      attacks: [{ name: 'Короткий меч', bonus: '+5', damage: '1d6+3' }],
      text: { equipment: 'Кожаный доспех\nВоровские инструменты\n- Верёвка' },
      spellcasting: { ability: 'int', slots: { 1: 2 }, spells: { 1: 'Маскировка, Щит' } },
    };
    const d = characterDiff(base, next);
    const list = (label: string) => d.lists.find((l) => l.label === label);
    expect(list('Атаки')).toMatchObject({ added: ['Короткий меч · +5 · 1d6+3'], removed: ['Кинжал · +5 · 1d4+3'] });
    expect(list('Снаряжение')).toMatchObject({ added: ['Верёвка'], removed: [] });
    expect(list('Навыки')!.removed).toHaveLength(1);
    expect(list('Заклинания 1-го круга')!.added).toEqual(['Маскировка', 'Щит']);
  });
});

describe('слияние, как в git', () => {
  const next: Dnd5eCharacter = {
    ...structuredClone(base),
    classes: [{ name: 'Плут', level: 4 }],
    hpMax: 27,
    abilities: { ...base.abilities, dex: 18 },
    attacks: [{ name: 'Короткий меч', bonus: '+5', damage: '1d6+3' }],
    skills: { stealth: 2, perception: 1, acrobatics: 1 },
    text: { equipment: '- Кожаный доспех\n- Верёвка' },
    spellcasting: { ability: 'int', slots: { 1: 2 }, spells: { 1: 'Маскировка, Щит' } },
  };
  const d = characterDiff(base, next);

  it('всё принято — получается новая версия', () => {
    const m = mergeCharacter(base, d, new Set(allIds(d)));
    expect(m).toEqual(next);
  });

  it('ничего не принято — остаётся прежняя', () => {
    expect(mergeCharacter(base, d, new Set())).toEqual(base);
  });

  it('по пунктам: уровень и меч — да, хиты — нет; верёвку добавить, инструменты не убирать; одно заклинание из двух', () => {
    const atk = d.lists.find((l) => l.id === 'attacks')!;
    const eq = d.lists.find((l) => l.id === 'text.equipment')!;
    const sp = d.lists.find((l) => l.id === 'spellcasting.spells.1')!;
    const m = mergeCharacter(
      base,
      d,
      new Set([
        'classes',
        'spellcasting.ability',
        'spellcasting.slots.1',
        lineId(atk, true, 'Короткий меч · +5 · 1d6+3'),
        lineId(eq, true, 'Верёвка'),
        lineId(sp, true, 'Щит'),
      ])
    );
    expect(m.classes[0]!.level).toBe(4);
    expect(m.hpMax).toBe(21);
    expect(m.abilities.dex).toBe(16);
    // Кинжал не убирали — остаётся, меч добавился.
    expect(m.attacks.map((x) => x.name)).toEqual(['Кинжал', 'Короткий меч']);
    expect(m.text.equipment).toBe('- Кожаный доспех\n- Воровские инструменты\n- Верёвка');
    expect(m.spellcasting).toEqual({ ability: 'int', slots: { 1: 2 }, spells: { 1: 'Щит' } });
    expect(m.skills).toEqual(base.skills);
  });
});

describe('экспорт LSS: заклинания-карточки', () => {
  it('в экспорте только номера заклинаний — предупреждение, без названий', () => {
    const r = fromLss({ data: JSON.stringify({ name: { value: 'Флей' } }), edition: '2024', spells: { mode: 'cards', prepared: ['a1', 'b2'], book: [] } });
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('(2)');
    expect(r.stats.spellcasting).toBeUndefined();
  });
});

describe('таблица заклинаний LSS', () => {
  // Как в ответе API LSS (формат Foundry): номер, «Русское [English]», круг в system.level.
  const light = { _id: '65d3c173f3d820fa1add4919', name: 'Свет [Light]', type: 'spell', system: { level: 0, school: 'evo' }, slug: 'light' };
  const shield = { _id: '698197c9a5dc6923c7028d88', name: 'Щит [Shield]', type: 'spell', system: { level: 1 } };
  const own = { _id: '6acf1032edf22844ee79088e', name: 'Насмешка барда', type: 'spell', system: { level: 1 } };

  it('находит заклинания на любой глубине, разбирает «Русское [English]», чужое пропускает', () => {
    const t = collectLssSpells({ data: { items: [light, { list: [shield, own] }], user: { _id: '65d3c173f3d820fa1add4910', name: 'Мастер' } } });
    expect(t).toEqual({
      [light._id]: { name: 'Свет', en: 'Light', level: 0 },
      [shield._id]: { name: 'Щит', en: 'Shield', level: 1 },
      [own._id]: { name: 'Насмешка барда', level: 1 },
    });
  });

  it('ответ «Гримуара»: массив кругов, в каждом — массив заклинаний', () => {
    expect(Object.keys(collectLssSpells([[light], [shield, own], []]))).toEqual([light._id, shield._id, own._id]);
  });

  it('заклинания-карточки персонажа — списками по кругам; ненайденные — в предупреждении', () => {
    const table = collectLssSpells([light, shield]);
    const j = { data: JSON.stringify({ name: { value: 'Флей' }, spellsInfo: { base: { code: 'cha' } } }), edition: '2024', spells: { mode: 'cards', prepared: [shield._id, light._id, own._id] } };
    const r = fromLss(j, table);
    expect(r.stats.spellcasting?.spells).toEqual({ 0: 'Свет', 1: 'Щит' });
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain('1 из 3');
    expect(fromLss(j, collectLssSpells([light, shield, own])).warnings).toEqual([]);
  });

  it('одно заклинание из баз 2014 и 2024 — одна строка, название — из подготовленных', () => {
    const shield14 = { _id: '65d3c172f3d820fa1add486a', name: 'Щит [Shield]', type: 'spell', system: { level: 1 } };
    const hand14 = { _id: '65d3c16af3d820fa1add43a8', name: 'Волшебная рука [Mage Hand]', type: 'spell', system: { level: 0 } };
    const hand24 = { _id: '698197c7a5dc6923c7028d3b', name: 'Магическая рука [Mage Hand]', type: 'spell', system: { level: 0 } };
    const table = collectLssSpells([shield, shield14, hand14, hand24]);
    const j = { data: JSON.stringify({ name: { value: 'Бурли' } }), edition: '2014', spells: { mode: 'cards', prepared: [hand14._id], book: [hand24._id, shield._id, shield14._id, own._id] } };
    const r = fromLss(j, table);
    expect(r.stats.spellcasting?.spells).toEqual({ 0: 'Волшебная рука', 1: 'Щит' });
    expect(r.warnings[0]).toContain('1 из 3');
  });

  it('аккаунт LSS: недостающие номера — запросами по обеим редакциям, по 50 штук', () => {
    const table = collectLssSpells([light]);
    const j = { jsonType: 'character', data: JSON.stringify({ name: { value: 'Майа' } }), edition: '2014', spells: { mode: 'cards', prepared: [light._id, own._id], book: [own._id, 'bad'] } };
    expect(lssWanted(j, table)).toEqual([
      `https://api.longstoryshort.app/spells/list/?ids=${own._id}&edition=2014`,
      `https://api.longstoryshort.app/spells/list/?ids=${own._id}&edition=2024`,
    ]);
    expect(lssWanted(j, collectLssSpells([light, own]))).toEqual([]);
    const many = Array.from({ length: 51 }, (_, i) => `6ae42888f54b39cedc8652${String(i).padStart(2, '0')}`);
    expect(lssWanted({ ...j, spells: { mode: 'cards', prepared: many } }, {})).toHaveLength(4);
    expect(lssWanted({ not: 'lss' }, {})).toEqual([]);
  });
});
