import { afterEach, beforeEach, expect, it } from 'vitest';
import { conditionsOf, editedConditions } from '../src/modules/initiative/conditions';
import initiative from '../src/modules/initiative/main';
import { setTableCards } from '../src/modules/initiative/table';
import type { InitiativeState } from '../src/modules/initiative/types';
import type { Card } from '../src/shared/cards';
import { systemOf } from '../src/systems';
import { ctx, run } from './helpers';

const ref = { scope: 'vault', id: 'hero' } as const;
const system = 'dnd5e-2014';
const c = { card: ref, name: 'Hero', side: 'party' };
const [first, second] = systemOf(system).tracker.conditions.list;
const act = (s: InitiativeState, name: string, payload?: unknown) => run(initiative, s, name, payload);
const start = initiative.initialState;
const add = (s: InitiativeState) => act(s, 'changeConditions', { ref, edit: { type: 'addCondition', name: first } });
beforeEach(() => setTableCards(() => ({ system, kind: 'character' } as Card)));
afterEach(() => { setTableCards(() => null); });

it('keeps sheet and tracker in sync across fights, saves, removal and prepared encounters', () => {
  let s = act(add(start), 'add', { c });
  const id = s.combatants[0]!.id;
  expect(s.combatants[0]?.conditions).toEqual([first]);
  s = act(s, 'toggleCondition', { id, condition: second });
  s = act(s, 'changeConditions', { ref, edit: { type: 'removeCondition', name: first } });
  expect(s.combatants[0]?.conditions).toEqual([second]);
  s = act(s, 'remove', { id });
  s = initiative.init!(JSON.parse(JSON.stringify(s)), ctx());
  expect(conditionsOf(s, ref)).toEqual([second]);
  s = act(s, 'createEncounter', { id: 'fight', name: 'test' });
  s = act(s, 'add', { c, encounter: 'fight' });
  s = act(s, 'startEncounter', { id: 'fight' });
  expect(s.combatants[0]?.conditions).toEqual([second]);
  expect(s.encounters[0]?.combatants[0]?.conditions).toEqual([]);
  s = act(s, 'setCondition', { id: s.combatants[0]!.id, from: second, to: null });
  expect(conditionsOf(act(s, 'clearFight'), ref)).toEqual([]);
});

it('keeps duplicates and enemies independent and migrates a legacy row', () => {
  const old = act(start, 'add', { c });
  old.combatants[0]!.conditions = [second!];
  const migrated = initiative.init!(old, ctx());
  expect(conditionsOf(act(migrated, 'clearFight'), ref)).toEqual([second]);
  const pair = act(migrated, 'add', { c });
  expect(add(pair)).toBe(pair);
  const enemy = act(start, 'add', { c: { ...c, side: 'enemy' } });
  expect(add(enemy)).toBe(enemy);
});

it('supports free aspects and valued pack conditions, rejecting stale steps', () => {
  const rules = { label: 'Effects', free: false, list: ['Fear'], valued: ['Fear'] };
  expect(editedConditions([], { type: 'addCondition', name: 'Fear' }, rules)).toEqual(['Fear 1']);
  expect(editedConditions(['Fear 1'], { type: 'raiseCondition', name: 'Fear 1' }, rules)).toEqual(['Fear 2']);
  expect(editedConditions(['Fear 2'], { type: 'lowerCondition', name: 'Fear 1' }, rules)).toBeUndefined();
  expect(editedConditions(['Fear 1'], { type: 'lowerCondition', name: 'Fear 1' }, rules)).toEqual([]);
  expect(editedConditions([], { type: 'addCondition', name: 'On fire' }, { ...rules, free: true })).toEqual(['On fire']);
});
