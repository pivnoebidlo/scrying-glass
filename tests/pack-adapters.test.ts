import { readFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { validatePack } from '../src/shared/syspack';
import { importersOf, sheetEntryTypes, trustedSheetEntry, inventoryEntryTypes } from '../src/systems';
import { registerPacks, sheetAdvancement } from '../src/systems/packs';
import { packCombatant } from '../src/systems/packCombatant';

const raw = JSON.parse(readFileSync('content/pf2e-core/system/pf2e.json', 'utf8'));
function install(data: unknown) {
  const pack = validatePack(data);
  if (typeof pack === 'string') throw Error(pack);
  registerPacks([pack]);
  return pack;
}
afterEach(() => registerPacks([]));

it('attaches Pathbuilder only while its pack is installed and requests it', () => {
  expect(importersOf(raw.id)).toEqual([]);
  const pack = install(raw);
  const adapters = importersOf(pack.id);
  expect(adapters.map(i => i.id)).toEqual(['pathbuilder']);
  const file = { build: { name: 'Fox', class: 'Rogue', abilities: {}, proficiencies: {} } };
  expect(adapters[0]!.read(file, {})).toMatchObject({ name: 'Fox', system: pack.id });
  install({ ...raw, importers: ['lss', 'unknown'] });
  expect(importersOf(pack.id)).toEqual([]);
  const other = install({ ...raw, id: 'other-game', importers: ['pathbuilder', 'lss'] });
  expect(importersOf(other.id)).toEqual([]);
  expect(trustedSheetEntry(other.id, 'pf2e-spell')).toBe(false);
  registerPacks([]);
  expect(importersOf(pack.id)).toEqual([]);
  expect(sheetEntryTypes(pack.id)).toEqual([]);
});

it('keeps installed pre-module packs usable without overwriting their data', () => {
  const old = { ...raw, format: 13, uses: ['npc'] };
  for (const k of ['inventoryTypes', 'stockSection', 'advancementFields', 'importers', 'combatEntry', 'sheetEntries', 'suggestedContent']) delete old[k];
  const pack = install(old);
  expect(old.uses).toEqual(['npc']);
  expect(sheetEntryTypes(pack.id)).toEqual(raw.sheetEntries);
  expect(trustedSheetEntry(pack.id, 'pf2e-spell')).toBe(true);
  expect(trustedSheetEntry(pack.id, 'note')).toBe(false);
  expect(importersOf(pack.id)[0]?.id).toBe('pathbuilder');
  expect(inventoryEntryTypes(pack.id)).toEqual(['pf2e-item']);
  expect(sheetAdvancement(pack.id).map(f => f.key).sort()).toEqual([...raw.advancementFields].sort());
  expect(pack.combatEntry).toMatchObject(raw.combatEntry);
});

it('only maps declared fields and entry types, even with a custom initiative rule', () => {
  const spec = { ...raw.combatEntry, initiative: 'level', hp: 'not_a_field', values: ['  Simple  '] };
  const pack = install({ ...raw, id: 'my-game', combatEntry: spec, sheetEntries: ['note', 'pf2e-spell', 'pf2e-spell'] });
  expect(sheetEntryTypes(pack.id)).toEqual(['pf2e-spell']);
  const entry = { type: spec.type, title: 'Trap', body: '', fields: { complexity: 'Simple', level: 2, not_a_field: 10 } };
  expect(packCombatant(pack, entry, 'test')).toMatchObject({ bonus: 2, maxHp: null });
  for (const bad of [{ initiative: 'none' }, { type: 'unknown' }, { values: [] }, { when: 'unknown' }]) {
    expect(install({ ...raw, combatEntry: { ...spec, ...bad } }).combatEntry).toBeUndefined();
  }
});
