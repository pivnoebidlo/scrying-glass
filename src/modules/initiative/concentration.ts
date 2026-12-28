import { systemOf } from '../../systems';
import type { RoomMember } from '../../shared/lssRoom';
import type { TrackerDef } from '../../systems/tracker';
import { syncConditions } from './conditions';
import type { Combatant, InitiativeState } from './types';

type Rules = NonNullable<TrackerDef['concentration']>;
type Action = { system: string; id: string; choice: 'start' | 'stop' | 'pass' | 'fail' };

function end(c: Combatant, rules: Rules): Combatant {
  return { ...c, conditions: c.conditions.filter(name => !rules.is(name)), focus: undefined };
}

export function concentration(s: InitiativeState, { id, system, choice }: Action) {
  const rules = systemOf(system).tracker.concentration;
  const row = s.combatants.find(c => c.id === id);
  if (!rules || !row) return s;
  let next: Combatant;
  if (choice === 'start' && !row.conditions.some(rules.is) && row.hp !== 0) {
    next = { ...row, conditions: [...row.conditions, rules.name()], focus: { checks: [] } };
  } else if (choice === 'pass' && row.focus?.checks.length) {
    next = { ...row, focus: { ...row.focus, checks: row.focus.checks.slice(1) } };
  } else if ((choice === 'stop' || (choice === 'fail' && row.focus?.checks.length)) && row.conditions.some(rules.is)) {
    next = end(row, rules);
  } else return s;
  const updated = { ...s, combatants: s.combatants.map(c => c === row ? next : c) };
  return choice === 'pass' ? updated : syncConditions(updated, id);
}

// Keep the existing sheet condition as the single source, even when LSS owns other conditions.
export function syncFocus(s: InitiativeState, rules: TrackerDef['concentration'], links: Record<string, string>,
  members: RoomMember[]) {
  if (!rules) return s;
  const ended: string[] = [];
  let changed = false;
  const combatants = s.combatants.map(c => {
    if (!c.conditions.some(rules.is)) {
      if (!c.focus) return c;
      changed = true;
      return { ...c, focus: undefined };
    }
    const id = links[c.id];
    const member = id ? members.find(m => m.id === id && m.freshness === 'current') : undefined;
    const blocked = id ? member?.details?.conditions?.some(item => rules.breaks(item.id, true))
      : c.conditions.some(name => rules.breaks(name));
    if ((id ? member?.current : c.hp) === 0 || blocked) {
      ended.push(c.id);
      changed = true;
      return end(c, rules);
    }
    const last = c.focus?.remote;
    let checks = c.focus?.checks ?? [];
    let remote: NonNullable<Combatant['focus']>['remote'];
    if (id && member?.current != null && member.max != null) {
      remote = { id, current: member.current, max: member.max, temp: member.temp ?? 0 };
      // A fresh HP drop is observable even when the player dealt damage directly in LSS.
      // A temp-only change could be a replacement grant, so wait for a damage receipt in that case.
      if (last?.id === id && last.max === remote.max && last.current > remote.current)
        checks = [...checks, last.current - remote.current + Math.max(0, last.temp - remote.temp)];
    }
    if (c.focus && last?.id === remote?.id && last?.current === remote?.current &&
        last?.max === remote?.max && last?.temp === remote?.temp) return c;
    changed = true;
    return { ...c, focus: { checks, remote } };
  });
  let next = changed ? { ...s, combatants } : s;
  for (const id of ended) next = syncConditions(next, id);
  return next;
}
