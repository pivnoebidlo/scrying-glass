import { afterEach, expect, it } from 'vitest';
import { blankCharacter } from '../src/systems/dnd5e/character';
import { healingInput, restRule } from '../src/systems/dnd5e/rest';
import { setTableCards } from '../src/modules/initiative/table';
import { setHealthSource } from '../src/modules/initiative/health';
import initiative from '../src/modules/initiative/main';
import { restSheets } from '../src/main/rest';
import type { Card } from '../src/shared/cards';
import type { RestRequest } from '../src/shared/rest';
import { run } from './helpers';

const hp = { current: 3, max: 30, temp: 4 };
const stats = blankCharacter();
stats.classes[0]!.level = 5;
stats.hitDie = '1d8';
stats.abilities.con = 14;
stats.spellcasting = { slots: { 1: 4 }, spells: {}, ability: 'int' };
stats.featureList = (['manual','short','long'] as const).map(recovery => ({
  id: recovery, name: recovery, origin: 'class', recovery, description: '', uses: 3,
}));
const usage = { 'slot:1': 3, 'feature:manual': 1, 'feature:short': 1, 'feature:long': 2, 'rest:hitDice': 3 };
const short: RestRequest = { type: 'rest', kind: 'short', before: hp, rolls: [3, 5], spent: 3, counters: [1] };
const long: RestRequest = { ...short, kind: 'long', rolls: [], counters: [3, 1, 2] };
const modern = restRule('dnd5e-2024');
const classic = restRule('dnd5e-2014');

it('adds Constitution to each real roll and restores only short rest features', () => {
  const result = modern(stats, hp, usage, short);
  expect(result?.hp).toEqual({ ...hp, current: 15 });
  expect(result?.usage).toEqual({ 'slot:1': 3, 'feature:manual': 1, 'feature:long': 2, 'rest:hitDice': 5 });
  expect(modern(stats, hp, usage, { ...short, rolls: [] })?.hp).toEqual(hp);
  const weak = { ...stats, abilities: { ...stats.abilities, con: 6 } };
  const low = { ...short, rolls: [1] };
  expect(modern(weak, hp, usage, low)?.hp.current).toBe(4);
  expect(classic(weak, hp, usage, low)?.hp.current).toBe(3);
});

it('restores all dice in 2024 and half the total, rounded down, in 2014', () => {
  expect(modern(stats, hp, usage, long)).toEqual({ hp: { ...hp, current: 30, temp: 0 }, usage: { 'feature:manual': 1 } });
  expect(classic(stats, hp, usage, long)?.usage).toEqual({ 'feature:manual': 1, 'rest:hitDice': 1 });
  expect(usage['rest:hitDice']).toBe(3);
});

it('rejects invalid rolls, stale requests and a long rest at zero', () => {
  for (const rolls of [[1, 1, 1], [1.5], [0], [9], [-1]])
    expect(modern(stats, hp, usage, { ...short, rolls })).toBeUndefined();
  expect(modern(stats, hp, usage, { ...long, rolls: [1] })).toBeUndefined();
  expect(modern(stats, hp, { ...usage, 'slot:1': 4 }, long)).toBeUndefined();
  expect(modern(stats, hp, usage, { ...short, spent: 0 })).toBeUndefined();
  expect(modern(stats, { ...hp, current: 1 }, usage, long)).toBeUndefined();
  const down = { ...hp, current: 0 };
  expect(classic(stats, down, usage, { ...long, before: down })).toBeUndefined();
  expect(modern(stats, down, usage, { ...short, before: down })).toBeUndefined();
});

afterEach(() => {
  setHealthSource(() => undefined);
  setTableCards(() => null);
});

it('applies party recovery to tracker and sheet together or rejects the whole stale selection', () => {
  const a = { id: 'a', scope: 'vault' } as const;
  const b = { id: 'b', scope: 'vault' } as const;
  setTableCards(ref => ({ ...ref, kind: 'character', system: 'dnd5e-2024', stats } as unknown as Card));
  setHealthSource(() => 30);
  const fight = run(initiative, { ...initiative.initialState, health: { 'vault:a': hp, 'vault:b': hp } }, 'add', { c: { card: a, side: 'party' } });
  const state = { initiative: fight, players: { used: { a: usage, b: usage } } };
  const targets = [a,b].map(ref => ({ ref, request: long }));
  const next = restSheets(state, targets)!;
  expect(next.initiative.combatants[0]).toMatchObject({ hp: 30, tempHp: 0 });
  expect(next.initiative.health?.['vault:b']?.current).toBe(30);
  expect(next.players.used['a']).toEqual({ 'feature:manual': 1 });
  expect(restSheets(next, targets)).toBeUndefined();
  setHealthSource(ref => ref.id === 'b' ? undefined : 30);
  expect(restSheets(state, targets)).toBeUndefined();
  expect(state.initiative.combatants[0]?.hp).toBe(3);
});

it('accepts a final healing total without adding CON or guessing spent dice', () => {
  const request = { ...short, rolls: [], total: { healing: 12, dice: 0 } };
  expect(modern(stats, hp, usage, request)?.hp).toEqual({ ...hp, current: 15 });
  expect(modern(stats, hp, usage, request)?.usage['rest:hitDice']).toBe(3);
  const both = classic(stats, hp, usage, { ...request, total: { healing: 40, dice: 2 } });
  expect(both?.usage['rest:hitDice']).toBe(5);
  expect(both?.hp.current).toBe(30);
  for (const total of [{ healing: -2, dice: 1 }, { healing: 3.2, dice: 1 }, { healing: 5, dice: 3 }])
    expect(modern(stats, hp, usage, { ...request, total })).toBeUndefined();
  for (const req of [short, long])
    expect(modern(stats, hp, usage, { ...req, total: request.total })).toBeUndefined();
});

it('resolves healing formulas once and keeps flat HP independent of Constitution', () => {
  const max = (sides: number) => sides;
  for (const [formula, faces] of [['1d8', [8]], ['2к4', [4,4]], ['3д10', [10,10,10]], [' 2 К 6 ', [6,6]]] as const) {
    const value = healingInput(formula, undefined, max);
    expect(value?.faces).toEqual(faces);
    expect(healingInput(formula, value, () => 1)).toBe(value);
    expect(value?.healing).toBe(faces.reduce<number>((a,b) => a+b, 0));
  }
  expect(healingInput('5')?.healing).toBe(5);
  expect(healingInput('')?.healing).toBe(0);
  for (const input of ['-2', '1d', '3.2', '0к4', '101д6', '1d0', '3д9999999999', '2d6+3', '4 6'])
    expect(healingInput(input)).toBeUndefined();
});
