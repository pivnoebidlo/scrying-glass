import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { packCombatant } from '../src/systems/packCombatant';
import { sheetEntryTypes } from '../src/systems';
import { systemEntries } from '../scripts/system-modules';
import { adventureHidden, systemFor, NO_ADVENTURE } from '../src/shared/adventures';
import { defaultSystem, SYSTEMLESS, systems, hasInventory, inventoryEntryTypes, sheetInventory, importersOf, systemOf } from '../src/systems';
import { registerPacks, sheetAdvancement } from '../src/systems/packs';
import { validatePack } from '../src/shared/syspack';

vi.mock('../src/systems/generated/adapter', () => ({ entries: {} }));
vi.mock('../src/systems/generated/plugin', () => ({ entries: {} }));

it('keeps the typed Node entry points identical to the default Electron build', () => {
  for (const [file, code] of systemEntries()) {
    expect(readFileSync('src/systems/generated/' + file, 'utf8')).toBe(code);
  }
  for (const code of systemEntries(['pf2e']).values()) expect(code).not.toContain('pathbuilder');
  expect(() => systemEntries(['typo'])).toThrow('Unknown system module');
  for (const family of ['dnd5e', 'pf2e']) {
    for (const code of systemEntries([family]).values()) expect(code).not.toContain('../' + family + '/');
  }
});

it('keeps old adventure identities and the demo when no rules are installed', () => {
  const adv = { ...NO_ADVENTURE, list: ['old', 'classic', 'demo', 'custom'], systems: {
    classic: 'dnd5e-2014', demo: SYSTEMLESS, custom: 'future-game',
  } };
  expect(systems).toEqual([]);
  expect(defaultSystem()).toBe(SYSTEMLESS);
  expect(systemFor(adv, null)).toBe(SYSTEMLESS);
  expect(systemFor(adv, 'old')).toBe('dnd5e-2024');
  expect(systemFor(adv, 'classic')).toBe('dnd5e-2014');
  expect(systemFor(adv, 'custom')).toBe('future-game');
  expect(adv.list.map(name => adventureHidden(adv, name))).toEqual([true, true, false, true]);
  const pack = validatePack(JSON.parse(readFileSync('content/fate-core/system/fate-core.json', 'utf8')));
  if (typeof pack === 'string') throw Error(pack);
  registerPacks([{ ...pack, id: 'dnd5e-2014' }, { ...pack, id: 'dnd5e-2024' }]);
  expect(systems).toEqual([]);
  const fate = { ...adv, systems: { ...adv.systems, custom: pack.id } };
  for (let i = 0; i < 2; i++) {
    registerPacks([pack]);
    expect(systemFor(fate, null)).toBe(pack.id);
    expect(systemFor(fate, 'old')).toBe('dnd5e-2024');
    expect(adventureHidden(fate, 'custom')).toBe(false);
    registerPacks([]);
    expect(adventureHidden(fate, 'custom')).toBe(true);
    expect(systemFor(fate, 'custom')).toBe(pack.id);
  }
});

it('runs Pathfinder advancement, inventory and the tracker with only the data pack', () => {
  const raw = JSON.parse(readFileSync('content/pf2e-core/system/pf2e.json', 'utf8'));
  const pack = validatePack(raw);
  if (typeof pack === 'string') throw Error(pack);
  registerPacks([pack]);
  try {
    expect(importersOf(pack.id)).toEqual([]);
    expect(sheetEntryTypes(pack.id)).toEqual(raw.sheetEntries);
    expect(packCombatant(pack, { type: 'pf2e-hazard', title: 'Плита', body: '',
      fields: { complexity: 'Сложная', stealth: '−3 (магия)', hp: 12 } }, 'trap.md'))
      .toMatchObject({ bonus: -3, maxHp: 12, entry: { initiativeSkill: { ru: 'Скрытность' } } });
    expect(systemOf(pack.id).combat({ hp: 31, ac: 17 })).toMatchObject({ hp: 31, ac: 17 });
    expect(sheetAdvancement(pack.id).map(f => f.key).sort()).toEqual([...raw.advancementFields].sort());
    expect(hasInventory(pack.id)).toBe(true);
    expect(inventoryEntryTypes(pack.id)).toEqual(['pf2e-item']);
    const card = { system: pack.id, stats: { consumables: [{ _id: 'p', name: 'Potion', stock: 3 }] } };
    const usage = { 'consumables:stock:p': 2 };
    const inventory = sheetInventory(card, usage);
    expect(inventory).toEqual([{ id: 'p', name: 'Potion', quantity: 1 }]);
    expect(sheetInventory({ ...card, inventory }, usage)).toEqual(inventory);
    expect(sheetInventory({ ...card, inventory: [] }, usage)).toEqual([]);
    const bad = validatePack({ ...raw, inventoryTypes: ['absent'], stockSection: 'skills', advancementFields: ['unknown', 'level', 'level'] });
    if (typeof bad === 'string') throw Error(bad);
    expect(bad.stockSection).toBeUndefined();
    expect(bad.inventoryTypes).toBeUndefined();
    expect(bad.advancementFields).toEqual(['level']);
  } finally {
    registerPacks([]);
  }
});
