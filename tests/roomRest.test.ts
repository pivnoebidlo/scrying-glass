import { readDetails, restExpectation, roomRules } from '../src/systems/dnd5e/roomRules';
import { afterEach, expect, it, vi } from 'vitest';
import { combatAction, sendHealth } from '../src/main/lssHealth';
import type { RoomMember } from '../src/shared/lssRoom';
import { roomRest, runRoomRest } from '../src/systems/dnd5e/roomRest';

const hero: RoomMember = {
  id: 'hero', name: 'Hero', current: 10, max: 30, temp: 4, heal: true, level: 4, freshness: 'current',
  actions: ['hp.current.reset', 'health.heal', 'hp.temp.set', 'resource.current.reset', 'exhaustion.adjust'],
  details: readDetails({
    attributes: { con: { modifier: 3, score: 14 } },
    hitDice: { current: 2, max: 4, die: 'd8', multi: {} }, exhaustion: 2,
    spellSlots: [{ level: 1, amount: 4, filled: 1 }], spellPactSlots: [{ level: 1, amount: 2, filled: 1 }],
    resources: [{ id: 'torch', name: 'Torches', current: 1, max: 5 }, { id: 'focus', name: 'Focus', current: 0, max: 2 }],
  }),
};
const choices = { resources: ['1'], exhaustion: true };
const edition = 'dnd5e-2024';
afterEach(() => vi.unstubAllGlobals());

it('uses the live modifier, limits physical rolls to remaining dice and leaves pact slots and dice manual', async () => {
  const plan = roomRest(hero, edition, 'short', [2, 4], choices)!;
  expect(plan.heal).toBe(12);
  expect(plan.left).toBe(2);
  expect(plan.steps.map(s => s.command)).toEqual([12, { type: 'resource.current.reset', resourceId: 'focus' }, undefined, undefined]);
  expect(roomRest(hero, edition, 'short', [9], choices)?.valid).toBe(false);
  const invalid = roomRest(hero, edition, 'short', [2, 2, 2], choices)!;
  const send = vi.fn();
  await runRoomRest(invalid, send);
  expect(send).not.toHaveBeenCalled();
});

it('uses only supported long-rest actions and never refills supplies by default', async () => {
  const plan = roomRest(hero, edition, 'long', [], choices)!;
  const send = vi.fn(async () => 'saved' as const);
  const report = await runRoomRest(plan, send);
  expect(send).toHaveBeenCalledTimes(4);
  expect(plan.steps.map(s => s.command && combatAction(roomRules, hero, s.command)).filter(Boolean)).toEqual([
    { type: 'hp.current.reset' }, { type: 'hp.temp.set', amount: 0 }, { type: 'exhaustion.adjust', delta: -1 },
    { type: 'resource.current.reset', resourceId: 'focus' },
  ]);
  expect(report.filter(r => r.status === 'manual')).toHaveLength(3);
  const limited = roomRest({ ...hero, actions: ['health.heal'] }, edition, 'long', [], choices)!;
  expect(limited.steps.filter(s => s.command).map(s => s.command)).toEqual([20]);
  expect(roomRest({ ...hero, current: 0 }, edition, 'long', [], choices)?.blocked).toBe(true);
});

it('never replays an uncertain command and reports the skipped steps separately', async () => {
  const send = vi.fn().mockResolvedValueOnce('saved').mockRejectedValueOnce(Error('lost receipt'));
  const result = await runRoomRest(roomRest(hero, edition, 'long', [], choices)!, send);
  expect(send).toHaveBeenCalledTimes(2);
  expect(result.slice(0,4).map(r => r.status)).toEqual(['saved', 'unknown', 'skipped', 'skipped']);
});

it('rejects a stale short-rest preview before sending, without rejecting unrelated earlier steps', async () => {
  const changed = { ...hero, current: 8 };
  expect(restExpectation(changed, { type: 'hp.temp.set', amount: 0 })).toBe(restExpectation(hero, { type: 'hp.temp.set', amount: 0 }));
  const post = vi.fn();
  vi.stubGlobal('fetch', post);
  const result = await sendHealth({
    rules: roomRules, room: 'r', member: hero.id, signal: new AbortController().signal, token: async () => 'test',
    current: () => changed, amount: 4, beforeSend: () => restExpectation(changed, 4) === restExpectation(hero, 4),
  });
  expect(result).toBe('unavailable');
  expect(post).not.toHaveBeenCalled();
});

it('sends the final HP gain once, capped at max, and reminds the GM about manual dice', async () => {
  const plan = (healing: number) => roomRest(hero, edition, 'short', [], { resources: [], exhaustion: false }, { healing, dice: 0 })!;
  const send = vi.fn(async () => 'saved' as const);
  const report = await runRoomRest(plan(12), send);
  expect(send.mock.calls).toEqual([[12, restExpectation(hero, 12)]]);
  expect(report[1]?.status).toBe('manual');
  expect(plan(45).heal).toBe(20);
  expect(plan(NaN).valid).toBe(false);
});
