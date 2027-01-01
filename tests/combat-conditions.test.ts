import { expect, it } from 'vitest';
import { dndTracker } from '../src/systems/dnd5e/tracker';
import { conditionId } from '../src/systems/dnd5e/conditions';
import { conditionChoices } from '../src/systems/tracker';

it('recognizes conditions saved in the other language and keeps concentration separate', () => {
  for (const saved of ['Poisoned', 'Отравлен']) {
    const choices = conditionChoices(dndTracker, [saved, 'Концентрация']);
    expect(choices.find(item => conditionId(item.label) === 'poisoned'))
      .toMatchObject({ selected: true, condition: saved });
    expect(choices.filter(item => item.selected)).toHaveLength(1);
    expect(choices.some(item => conditionId(item.label) === 'concentration')).toBe(false);
  }
});

it('removes the stored level, starts at one, and preserves digits in unvalued names', () => {
  const tracker = { ...dndTracker, conditions: {
    label: 'Conditions', list: ['Frightened', 'Slowed', 'Mark 2', 'Mark 2'], free: false,
    valued: ['Frightened', 'Slowed'],
  } };
  expect(conditionChoices(tracker, ['Frightened 3', 'Mark 2'])).toEqual([
    { label: 'Frightened', selected: true, condition: 'Frightened 3' },
    { label: 'Slowed', selected: false, condition: 'Slowed 1' },
    { label: 'Mark 2', selected: true, condition: 'Mark 2' },
  ]);
});
