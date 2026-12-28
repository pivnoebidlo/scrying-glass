import { refKey, sameRef, type CardRef } from '../../shared/cards';
import { systemOf } from '../../systems';
import { conditionValue, type TrackerDef } from '../../systems/tracker';
import { atTable, tableCharacter } from './table';
import type { InitiativeState } from './types';

export type ConditionEdit = { type: 'addCondition' | 'removeCondition' | 'raiseCondition' | 'lowerCondition'; name: string };
type Rules = TrackerDef['conditions'];

export function conditionsOf(s: InitiativeState, ref: CardRef): string[] | undefined {
  if (ref.scope === 'srd') return;
  const row = s.combatants.find(c => sameRef(c.card, ref));
  if (row && !atTable(row, s.combatants)) return;
  return s.sheetConditions?.[refKey(ref)] ?? row?.conditions ?? [];
}

export function levelOf(name: string, rules: Rules) {
  const parsed = conditionValue(name);
  return parsed.value != null && rules.valued?.includes(parsed.name) ? parsed : undefined;
}

export function editedConditions(active: string[], edit: ConditionEdit, rules: Rules): string[] | undefined {
  if (!edit || typeof edit.name !== 'string') return;
  const { type, name } = edit;
  if (type === 'addCondition') {
    if (!name.trim() || name !== name.trim() || name.length > 120 || /[\x00-\x1f]/.test(name) || active.length >= 100) return;
    if (!rules.free && !rules.list.includes(name)) return;
    const base = levelOf(name, rules)?.name ?? name;
    if (active.some(c => (levelOf(c, rules)?.name ?? c) === base)) return;
    return [...active, rules.valued?.includes(base) ? base + ' 1' : name];
  }
  if (!active.includes(name)) return;
  if (type === 'removeCondition') return active.filter(c => c !== name);
  if (type !== 'raiseCondition' && type !== 'lowerCondition') return;
  const level = levelOf(name, rules);
  if (!level || level.value == null) return;
  const next = level.value + (type === 'raiseCondition' ? 1 : -1);
  if (!Number.isSafeInteger(next) || next < 0) return;
  return next ? active.map(c => c === name ? level.name + ' ' + next : c) : active.filter(c => c !== name);
}

export function changeConditions(s: InitiativeState, { ref, edit }: { ref: CardRef; edit: ConditionEdit }) {
  const card = tableCharacter(ref);
  const old = conditionsOf(s, ref);
  if (!card || !old) return s;
  const conditions = editedConditions(old, edit, systemOf(card.system).tracker.conditions);
  if (!conditions) return s;
  return {
    ...s, sheetConditions: { ...s.sheetConditions, [refKey(ref)]: conditions },
    combatants: s.combatants.map(c => sameRef(c.card, ref) ? { ...c, conditions } : c),
  };
}

// A single party row mirrors the sheet. Legacy rows seed it once. Templates and duplicate tokens stay independent.
export function syncConditions(s: InitiativeState, editedId?: string): InitiativeState {
  let saved = s.sheetConditions;
  let changed = false;
  const combatants = s.combatants.map(c => {
    if ((editedId && c.id !== editedId) || !c.card || !atTable(c, s.combatants) || !tableCharacter(c.card)) return c;
    const key = refKey(c.card);
    const previous = saved?.[key];
    if (editedId || !previous) {
      if (!previous && !c.conditions.length) return c;
      saved = { ...saved, [key]: c.conditions };
      changed = true;
      return c;
    }
    if (previous.length === c.conditions.length && previous.every((v, i) => v === c.conditions[i])) return c;
    changed = true;
    return { ...c, conditions: previous };
  });
  return changed ? { ...s, sheetConditions: saved, combatants } : s;
}
