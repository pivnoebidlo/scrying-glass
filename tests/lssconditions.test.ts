import initiative from '../src/modules/initiative/main';
import { run } from './helpers';
import { afterEach, expect, it } from 'vitest';
import { combatRoomTargets, conditionTargets, displayConditionLabels } from '../src/main/lssHealth';
import { readDetails } from '../src/systems/dnd5e/roomRules';
import type { Combatant } from '../src/modules/initiative/types';
import { getLang, setLang } from '../src/shared/i18n';
import type { RoomMember } from '../src/shared/lssRoom';
import { importersOf, systemOf } from '../src/systems';
import { roomConditions } from '../src/systems/dnd5e/conditions';

const initial = getLang();
afterEach(() => setLang(initial));
const member: RoomMember = {
  id: 'm', name: 'Hero', freshness: 'current',
  details: readDetails({ statuses: [
    { kind: 'condition', id: 'frightened' }, { kind: 'condition', id: 'prone', locked: true },
    { kind: 'effect', id: 'invisible' },
  ], exhaustion: 2 }),
};
const hero = { id: 'hero', conditions: ['Испуган', 'Концентрация', 'Истощение'] } as Combatant;
const targets = { hero: 'm' };

it('keeps HP local outside a confirmed roster and protects linked HP during reconnect', () => {
  const links = { ...targets, absent: 'missing' };
  const room = { status: 'live' as const, members: [member], write: true };
  expect(combatRoomTargets(room, links)).toEqual({ targets, conditionTargets: targets });
  expect(combatRoomTargets({ ...room, members: [] }, links).targets).toEqual({});
  expect(combatRoomTargets({ ...room, write: false }, links)).toEqual({ targets: {}, conditionTargets: targets });
  expect(combatRoomTargets({ ...room, members: [{ ...member, freshness: 'stale' }] }, links).targets).toEqual(targets);
  expect(combatRoomTargets({ ...room, status: 'retry', members: [] }, links).targets).toEqual(links);
  expect(combatRoomTargets({ ...room, status: 'idle', members: [] }, links).targets).toEqual({});
});

it('shows only remote conditions on the strip without deleting local effects', () => {
  setLang('en');
  const project = importersOf('dnd5e-2024').find(i => i.id === 'lss')?.roomConditions;
  expect(displayConditionLabels([hero], targets, [member], project)).toEqual({
    hero: ['Frightened', 'Prone', 'Exhaustion 2'],
  });
  setLang('ru');
  expect(roomConditions(member)).toEqual(['Испуган', 'Сбит с ног', 'Истощение 2']);
  expect(hero.conditions).toEqual(['Испуган', 'Концентрация', 'Истощение']);
});

it('keeps dormant local effects hidden even when LSS is stale or empty', () => {
  expect(displayConditionLabels([hero], {}, [member], roomConditions)).toEqual({});
  expect(displayConditionLabels([hero], targets, [], roomConditions)).toEqual({ hero: [] });
  expect(displayConditionLabels([hero], targets, [{ ...member, freshness: 'stale' }], roomConditions)).toEqual({ hero: [] });
  expect(displayConditionLabels([{ ...hero, hidden: true }], targets, [member], roomConditions)).toEqual({});
  expect(displayConditionLabels([hero], targets, [{ ...member, details: readDetails({ statuses: [], exhaustion: 0 }) }], roomConditions)).toEqual({ hero: [] });
});

it('keeps other systems independent of LSS, including valued and free-text conditions', () => {
  const local = { ...hero, conditions: ['Frightened 2', 'Custom aspect'] };
  for (const id of ['pf2e', 'fate', 'unknown']) {
    const project = importersOf(id).find(i => i.id === 'lss')?.roomConditions;
    expect(project).toBeUndefined();
    expect(displayConditionLabels([local], targets, [member], project)).toEqual({});
  }
  expect(systemOf('unknown').tracker.conditions.free).toBe(true);
  expect(local.conditions).toEqual(['Frightened 2', 'Custom aspect']);
});

it('adding or removing a local condition never edits the linked sheet or saves a remote label', () => {
  setLang('ru');
  const start = run(initiative, initiative.initialState, 'add', { c: { name: 'Тестовый герой', side: 'party' } });
  const id = start.combatants[0]!.id;
  const toggle = { id, condition: 'Испуган' };
  const local = run(initiative, start, 'toggleCondition', toggle);
  const overlay = (rows: Combatant[]) => displayConditionLabels(rows, { [id]: 'm' }, [member], roomConditions);
  expect(local.combatants[0]?.conditions).toEqual(['Испуган']);
  expect(overlay(local.combatants)[id]).toEqual(['Испуган', 'Сбит с ног', 'Истощение 2']);
  const cleared = run(initiative, local, 'toggleCondition', toggle);
  expect(cleared.combatants[0]?.conditions).toEqual([]);
  expect(overlay(cleared.combatants)).toEqual(overlay(local.combatants));
  expect(member.details?.conditions?.map(c => c.id)).toEqual(['frightened', 'prone']);
});

it('routes by connection, independently of write access, until the character leaves or is paused', () => {
  const links = { hero: 'm', absent: 'missing' };
  expect(conditionTargets({ status: 'live', members: [member], write: true }, links)).toEqual(targets);
  expect(conditionTargets({ status: 'live', members: [member], write: false }, links)).toEqual(targets);
  expect(conditionTargets({ status: 'live', members: [member], write: true }, {})).toEqual({});
  expect(conditionTargets({ status: 'live', members: [] }, targets)).toEqual({});
  expect(conditionTargets({ status: 'retry', members: [] }, targets)).toEqual(targets);
  expect(conditionTargets({ status: 'idle', members: [] }, targets)).toEqual({});
});
