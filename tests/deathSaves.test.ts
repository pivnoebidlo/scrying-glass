import { roomRules } from '../src/systems/dnd5e/roomRules';
import { afterEach, expect, it } from 'vitest';
import initiative from '../src/modules/initiative/main';
import { changeHealth, setHealthSource, writeHealth } from '../src/modules/initiative/health';
import { refreshed } from '../src/modules/initiative/order';
import { roomDamage, syncHealth } from '../src/main/lssHealth';
import { updateRoster } from '../src/main/lssProtocol';
import { dndTracker } from '../src/systems/dnd5e/tracker';
import { run } from './helpers';

const card = { scope: 'vault', id: 'hero' } as const;
const start = run(initiative, initiative.initialState, 'add', { c: { card, side: 'party', hp: 0, maxHp: 10 } });
const id = start.combatants[0]!.id;
const saves = (s: typeof start) => s.combatants[0]?.deathSaves;
const set = (s: typeof start, track: string, mark: number) => run(initiative, s, 'markDeathSave', { id, track, mark });

it('ignores manual death saves when the active system has no such rule', () => {
  setHealthSource(() => undefined);
  expect(set(start, 'failure', 1)).toBe(start);
});

it('marks, corrects and limits death saves to party heroes at zero HP', () => {
  setHealthSource(() => undefined, () => dndTracker.deathSaves);
  const one = set(start, 'success', 1);
  const two = set(one, 'failure', 2);
  expect(saves(two)).toEqual({ success: 1, failure: 2 });
  const dead = set(two, 'failure', 3);
  expect(set(dead, 'success', 3)).toBe(dead);
  expect(set(dead, 'failure', 3)).toEqual(two);
  const stable = set(two, 'success', 3);
  expect(set(stable, 'failure', 3)).toBe(stable);
  expect(saves(set(stable, 'success', 3))?.success).toBe(2);
  expect(set(start, 'failure', 4)).toBe(start);
  expect(set(start, 'fake', 2)).toBe(start);
  const enemy = run(initiative, one, 'update', { id, changes: { side: 'enemy' } });
  expect(saves(enemy)).toBeUndefined();
  expect(set(enemy, 'success', 1)).toBe(enemy);
  expect(refreshed(dead.combatants[0]!).deathSaves).toBeUndefined();
});

it('clears saves when healed from tracker or sheet but ignores temporary HP', () => {
  setHealthSource(() => undefined, () => dndTracker.deathSaves);
  const down = set(start, 'success', 2);
  const healed = run(initiative, down, 'changeHp', { id, amount: 1 });
  expect(saves(healed)).toBeUndefined();
  expect(set(healed, 'failure', 1)).toBe(healed);
  expect(saves(writeHealth(down, card, { current: 0, temp: 4, max: 10 }))).toEqual(saves(down));
  expect(saves(writeHealth(down, card, { current: 5, temp: 4, max: 10 }))).toBeUndefined();
});

it('keeps GM corrections until LSS counters change or the hero heals', () => {
  setHealthSource(() => undefined, () => dndTracker.deathSaves);
  const sync = (state: typeof start, failure: number, current = 0, temp = 0) =>
    syncHealth(state, { [id]: 'lss' }, updateRoster(roomRules, [{ id: 'lss', name: 'Test', freshness: 'missing' }], 'character', {
      characterId: 'lss', freshness: 'current', snapshot: { hp: { deathFails: failure, deathSuccesses: 1, current, max: 10, temp } },
    }));
  const linked = sync(start, 1);
  expect(saves(linked)).toMatchObject({ success: 1, failure: 1 });
  const marked = set(linked, 'success', 2);
  expect(sync(marked, 1, 0, 3)).toBe(marked);
  expect(saves(sync(marked, 2))).toMatchObject({ success: 1, failure: 2 });
  expect(saves(sync(marked, 1, 5))).toBeUndefined();
  expect(saves(sync(start, 4))).toBeUndefined();
});

afterEach(() => setHealthSource(() => undefined));
const hit = (s: typeof start, damage: number) => run(initiative, s, 'changeHp', { id, amount: -damage });
const atSix = run(initiative, start, 'update', { id, changes: { hp: 6, maxHp: 12 } });

it('requires a single hit reaching the inclusive threshold and never carries negative HP into healing', () => {
  expect(saves(hit(atSix, 18))).toBeUndefined();
  setHealthSource(() => undefined, () => dndTracker.deathSaves);
  expect(saves(hit(atSix, 6))).toBeUndefined();
  const near = hit(atSix, 17);
  expect(saves(near)).toMatchObject({ excess: 11, failure: 0 });
  const second = hit(near, 2);
  expect(saves(second)).toMatchObject({ excess: 2, failure: 1 });
  expect(hit(second, -1).combatants[0]).toMatchObject({ hp: 1, deathSaves: undefined });
  expect(saves(hit(atSix, 18))).toMatchObject({ massive: true, excess: 12, failure: 3 });
  expect(saves(hit(atSix, 19))).toMatchObject({ massive: true, excess: 13, failure: 3 });
  expect(saves(hit(set(start, 'success', 3), 1))).toMatchObject({ success: 0, failure: 1 });
  expect(saves(hit(start, 10))).toMatchObject({ massive: true, failure: 3 });
  expect(saves(set(hit(atSix, 18), 'failure', 3))?.massive).toBeUndefined();
});

it('accounts for temporary HP on the tracker, GM sheet and phone', () => {
  setHealthSource(() => 12, () => dndTracker.deathSaves);
  const local = writeHealth(atSix, card, { current: 6, max: 12, temp: 4 });
  expect(saves(hit(local, 18))).toMatchObject({ excess: 8, failure: 0 });
  const dead = changeHealth(local, { ref: card, action: { type: 'adjustHp', amount: -22 } });
  expect(saves(dead)).toMatchObject({ massive: true, excess: 12, failure: 3 });
  expect(hit(dead, -1).combatants[0]?.hp).toBe(1);
});

it('only annotates compatible LSS snapshots and avoids double-counting failures', () => {
  setHealthSource(() => undefined, () => dndTracker.deathSaves);
  const before = { id: 'm', name: 'hero', current: 6, temp: 2, max: 12, freshness: 'current' as const };
  const after = { ...before, current: 0, temp: 0, deathSaves: { success: 0, failure: 0 } };
  const down = syncHealth(atSix, { [id]: 'm' }, [after]);
  expect(roomDamage(down, id, before, after, 7)).toBe(down);
  const dead = roomDamage(down, id, before, after, 20);
  expect(saves(dead)).toMatchObject({ massive: true, excess: 12, failure: 3 });
  expect(syncHealth(dead, { [id]: 'm' }, [after])).toBe(dead);
  const marked = { ...after, deathSaves: { success: 0, failure: 1 } };
  const latest = syncHealth(down, { [id]: 'm' }, [marked]);
  expect(saves(roomDamage(latest, id, after, marked, 4))?.failure).toBe(1);
  expect(saves(roomDamage(latest, id, marked, marked, 4))?.failure).toBe(2);
});
