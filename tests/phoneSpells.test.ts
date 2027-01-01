import { expect, it } from 'vitest';
import { readDetails } from '../src/systems/dnd5e/roomRules';
import { phoneSpellLevels } from '../src/systems/dnd5e/phoneSpells';

const casting = {
  ability: 'int' as const, slots: { 1: 3, 3: 2 },
  spells: { 0: 'Свет, Починка', 1: '*Щит* — реакция' },
};

it('keeps cantrips, rich notes and levels with only slots', () => {
  expect(phoneSpellLevels(casting, false)).toMatchObject([
    { level: '0', names: ['Свет', 'Починка'], amount: 0 },
    { level: '1', markdown: '*Щит* — реакция', amount: 3 },
    { level: '3', names: [], amount: 2 },
  ]);
});

it('preserves pact-only snapshots and never substitutes editable local counts', () => {
  const details = readDetails({
    spellPactSlots: [{ level: 2, amount: 2, filled: 1 }],
    preparedSpells: [{ level: 2, name: 'One, two' }],
  });
  expect(phoneSpellLevels(casting, true, details)).toMatchObject([
    { level: '2', names: ['One, two'], amount: 0, slots: [{ pact: true, filled: 1, amount: 2 }] },
  ]);
  expect(phoneSpellLevels(casting, true, { spells: [] })).toEqual([]);
});

it('keeps both kinds of slots separate even at the same level', () => {
  const details = readDetails({ preparedSpells: [], spellSlots: [{ amount: 3 }], spellPactSlots: [{ amount: 1 }] });
  expect(phoneSpellLevels(casting, true, details)).toMatchObject([
    { level: '1', names: [], slots: [{ pact: false, amount: 3 }, { pact: true, amount: 1 }] },
  ]);
});
