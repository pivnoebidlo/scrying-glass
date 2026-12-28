import { expect, it } from 'vitest';
import { roomDamage, syncHealth } from '../src/main/lssHealth';
import { syncFocus, concentration } from '../src/modules/initiative/concentration';
import initiative from '../src/modules/initiative/main';
import { writeHealth, changeHealth, setHealthSource } from '../src/modules/initiative/health';
import { dndTracker } from '../src/systems/dnd5e/tracker';
import { ctx, run } from './helpers';

const system = 'dnd5e-2024';
const rules = dndTracker.concentration!;
const ref = { scope: 'vault', id: 'hero' } as const;
const start = run(initiative, initiative.initialState, 'add', { c: { side: 'party', hp: 100, maxHp: 100, card: ref } });
const id = start.combatants[0]!.id;
const act = (s: typeof start, choice: 'pass' | 'fail' | 'start' | 'stop') => concentration(s, { id, system, choice });
const hit = (s: typeof start, damage: number) => run(initiative, s, 'changeHp', { id, amount: -damage });
const checks = (s: typeof start) => s.combatants[0]!.focus?.checks;

it('uses the edition-specific concentration DC and leaves other systems alone', () => {
  expect([1, 21, 23, 80].map(n => rules.dc(n, system))).toEqual([10, 10, 11, 30]);
  expect(rules.dc(80, 'dnd5e-2014')).toBe(40);
  expect(concentration(start, { system: 'fate-core', id, choice: 'start' })).toBe(start);
});

it('queues each hit and removes the existing sheet condition on failure or incapacitation', () => {
  const active = act(start, 'start');
  const injured = hit(hit(active, 25), 6);
  expect(checks(injured)).toEqual([25, 6]);
  expect(checks(act(injured, 'pass'))).toEqual([6]);
  expect(act(injured, 'fail').combatants[0]?.conditions).toEqual([]);
  expect(checks(act(injured, 'fail'))).toBeUndefined();
  const down = syncFocus(hit(active, 100), rules, {}, []);
  expect(down.combatants[0]?.conditions).toEqual([]);
  const stunned = run(initiative, active, 'toggleCondition', { id, condition: 'Stunned' });
  expect(syncFocus(stunned, rules, {}, []).combatants[0]?.conditions).toEqual(['Stunned']);
  expect(checks(hit(start, 5))).toBeUndefined();
});

it('includes absorbed damage on a sheet but ignores healing and temp grants', () => {
  setHealthSource(() => 100);
  try {
    let s = writeHealth(act(start, 'start'), ref, { current: 100, max: 100, temp: 30 });
    for (const amount of [-25, -10, 4]) s = changeHealth(s, { ref, action: { type: 'adjustHp', amount } });
    expect(checks(s)).toEqual([25, 10]);
  } finally { setHealthSource(() => undefined); }
});

it('seeds LSS without a phantom check and handles drops and confirmed temp-only hits once', () => {
  const member = { id: 'r', name: 'R', freshness: 'current' as const, current: 60, temp: 14, max: 80 };
  const sync = (s: typeof start, current: number, temp = 0) =>
    syncFocus(s, rules, { [id]: 'r' }, [{ ...member, current, temp }]);
  let s = sync(act(start, 'start'), 60, 14);
  expect(checks(s)).toEqual([]);
  s = sync(s, 60, 10);
  expect(checks(s)).toEqual([]);
  s = roomDamage(s, id, member, { ...member, temp: 10 }, 4);
  s = sync(s, 45);
  expect(checks(s)).toEqual([4, 25]);
  expect(sync(s, 45)).toBe(s);
  expect(checks(sync(s, 0))).toBeUndefined();
});

it('keeps concentration and queued saves through startup with an unconscious local fallback', () => {
  const links = { [id]: 'r' };
  const hero = { id: 'r', name: 'R', freshness: 'current' as const, current: 19, max: 36 };
  const saved = writeHealth(start, ref, { current: 0, max: 36, temp: 0 });
  const active = act(syncHealth(saved, links, [hero]), 'start');
  const before = syncFocus(active, rules, links, [{ ...hero, current: 24 }]);
  const injured = syncFocus(before, rules, links, [hero]);
  expect(checks(injured)).toEqual([5]);
  setHealthSource(() => 36);
  try {
    const loaded = initiative.init!(JSON.parse(JSON.stringify(injured)), ctx());
    expect(loaded.combatants[0]?.hp).toBe(0);
    const connecting = syncFocus(loaded, rules, links, []);
    const live = syncFocus(syncHealth(connecting, links, [hero]), rules, links, [hero]);
    expect(live.combatants[0]?.conditions).toContain(rules.name());
    expect(checks(live)).toEqual([5]);
    expect(checks(syncFocus(live, rules, links, [{ ...hero, current: 0 }]))).toBeUndefined();
    expect(checks(syncFocus(loaded, rules, {}, []))).toBeUndefined();
  } finally { setHealthSource(() => undefined); }
});
