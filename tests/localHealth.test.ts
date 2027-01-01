import { afterEach, beforeEach, expect, it } from 'vitest';
import initiative from '../src/modules/initiative/main';
import { changeHealth, healthOf, setHealthSource } from '../src/modules/initiative/health';
import type { InitiativeState } from '../src/modules/initiative/types';
import { setTableCards } from '../src/modules/initiative/table';
import type { Card } from '../src/shared/cards';
import { ctx, run } from './helpers';

const ref = { scope: 'vault', id: 'pc' } as const;
const c = { card: ref, name: 'Hero', side: 'party', hp: 20, maxHp: 20 };
const act = (s: InitiativeState, name: string, payload?: unknown) => run(initiative, s, name, payload);
const start = initiative.initialState;
const adjust = (s: InitiativeState, amount: number) => changeHealth(s, { ref, action: { type: 'adjustHp', amount } });
const temp = (s: InitiativeState, amount: number, before = 0) => changeHealth(s, { ref, action: { type: 'setTempHp', amount, before } });
beforeEach(() => { setHealthSource(r => r.id === ref.id ? 20 : undefined); });
afterEach(() => { setHealthSource(() => undefined); });

it('keeps damage and temporary HP across combat, removal, reload and a prepared encounter', () => {
  let s = temp(adjust(start, -7), 6);
  s = act(s, 'add', { c });
  const id = s.combatants[0]!.id;
  expect(s.combatants[0]).toMatchObject({ hp: 13, tempHp: 6, maxHp: 20 });
  s = act(s, 'changeHp', { id, amount: -4 });
  expect(healthOf(s, ref, 20)).toEqual({ current: 13, temp: 2, max: 20 });
  s = adjust(s, -5);
  expect(s.combatants[0]).toMatchObject({ hp: 10, tempHp: 0 });
  s = act(s, 'remove', { id });
  s = initiative.init!(JSON.parse(JSON.stringify(s)), ctx());
  s = act(s, 'createEncounter', { id: 'battle', name: 'Fight' });
  s = act(s, 'add', { c, encounter: 'battle' });
  s = act(s, 'startEncounter', { id: 'battle' });
  expect(s.combatants[0]?.hp).toBe(10);
  expect(s.encounters[0]?.combatants[0]?.hp).toBe(20);
  s = act(adjust(s, -30), 'clearFight');
  expect(healthOf(s, ref, 20)?.current).toBe(0);
  expect(act(s, 'add', { c }).combatants[0]?.hp).toBe(0);
});

it('replaces temp HP, caps healing and preserves the existing tracker on migration', () => {
  let s = act(start, 'add', { c: { ...c, hp: 9 } });
  s = temp(temp(s, 7), 3, 7);
  expect(healthOf(s, ref, 20)).toEqual({ current: 9, temp: 3, max: 20 });
  expect(temp(s, 8, 7)).toBe(s);
  s = adjust(s, 99);
  expect(s.combatants[0]).toMatchObject({ hp: 20, tempHp: 3 });
  setHealthSource(() => 11);
  s = act(s, 'resync', { system: 'dnd5e-2024' });
  expect(s.combatants[0]).toMatchObject({ hp: 11, maxHp: 11, tempHp: 3 });
});

it('leaves other systems, non-party actors and duplicate tokens independent', () => {
  const enemy = act(start, 'add', { c: { ...c, side: 'enemy' } });
  expect(adjust(enemy, -2)).toBe(enemy);
  const pair = act(act(start, 'add', { c }), 'add', { c });
  expect(adjust(pair, -2)).toBe(pair);
  setHealthSource(() => undefined);
  const other = act(start, 'add', { c });
  expect(other.health).toBeUndefined();
  expect(act(other, 'changeHp', { id: other.combatants[0]!.id, amount: -2 }).combatants[0]?.hp).toBe(18);
});

it('keeps the lower current HP when the maximum changes twice outside combat', () => {
  let s = adjust(start, -1);
  setHealthSource(() => 10);
  s = act(s, 'resync', { system: 'dnd5e-2024' });
  setHealthSource(() => 20);
  s = act(s, 'resync', { system: 'dnd5e-2024' });
  expect(healthOf(s, ref, 20)?.current).toBe(10);
});

it('restores local tracking when the duplicate leaves or the link is paused', () => {
  let s = act(act(temp(start, 5), 'add', { c }), 'add', { c });
  expect(s.combatants.every(row => row.tempHp === undefined)).toBe(true);
  s = act(s, 'remove', { id: s.combatants[0]!.id });
  expect(s.combatants[0]?.tempHp).toBe(5);
  setHealthSource(() => undefined);
  s = act(s, 'resync', { system: 'dnd5e-2024' });
  expect(s.combatants[0]?.tempHp).toBeUndefined();
  expect(adjust(s, -2)).toBe(s);
  setHealthSource(() => 20);
  expect(act(s, 'resync', { system: 'dnd5e-2024' }).combatants[0]?.tempHp).toBe(5);
});

it('keeps temporary HP on a persisted row while the character module is missing', () => {
  const saved = act(temp(adjust(start, -2), 4), 'add', { c });
  try {
    setTableCards(() => ({ system: 'missing-module', kind: 'character' } as Card));
    setHealthSource(() => undefined);
    const offline = initiative.init!(JSON.parse(JSON.stringify(saved)), ctx());
    expect(offline.combatants[0]).toMatchObject({ hp: 18, maxHp: 20, tempHp: 4 });
    expect(offline.health).toEqual(saved.health);
    setTableCards(() => ({ system: 'dnd5e-2014', kind: 'character' } as Card));
    setHealthSource(() => 20);
    const restored = initiative.init!(JSON.parse(JSON.stringify(offline)), ctx());
    expect(restored.combatants).toEqual(saved.combatants);
  } finally { setTableCards(() => null); }
});
