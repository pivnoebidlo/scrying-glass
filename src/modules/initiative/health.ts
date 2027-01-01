import { refKey, sameRef, type CardRef } from '../../shared/cards';
import { applyHealth, healthAction, type Health, type HealthAction } from '../../shared/health';
import type { Combatant, InitiativeState } from './types';
import type { TrackerDef } from '../../systems/tracker';
import { atTable, tableCharacter } from './table';
import { systems } from '../../systems';

// Only the main process resolves a card and checks whether its system and link allow local HP.
let maximum: (ref: CardRef) => number | undefined = () => undefined;
let deathRule: () => TrackerDef['deathSaves'] = () => undefined;
export const setHealthSource = (read: typeof maximum, rule: typeof deathRule = () => undefined) => {
  maximum = read;
  deathRule = rule;
};

// The caller has already applied the HP change. Only annotate the active combatant.
export function afterDamage(c: Combatant, before: Health, damage: number, alreadyCounted = false): Combatant {
  if (!Number.isSafeInteger(damage) || damage <= 0) return c;
  if (c.focus && !c.focus.remote && c.hp !== 0)
    return { ...c, focus: { checks: [...c.focus.checks, damage] } };
  if (c.side !== 'party' || c.hp !== 0) return c;
  const rule = deathRule();
  if (!rule) return c;
  const deathSaves = rule.damage(c.deathSaves, before, damage, alreadyCounted);
  return deathSaves === c.deathSaves ? c : { ...c, deathSaves };
}

export function markDeathSave(s: InitiativeState, { id, track, mark }: { id: string; track: 'success' | 'failure'; mark: number }) {
  const row = s.combatants.find(c => c.id === id);
  const deathSaves = row && deathRule()?.mark(row, track, mark);
  if (!deathSaves) return s;
  return { ...s, combatants: s.combatants.map(c => c === row ? { ...c, deathSaves } : c) };
}

export const localHealthMax = (ref: CardRef) => maximum(ref);

export function healthOf(s: InitiativeState, ref: CardRef, max: number): Health | undefined {
  if (ref.scope === 'srd' || !Number.isSafeInteger(max) || max < 1) return;
  const rows = s.combatants.filter(c => sameRef(c.card, ref));
  if (rows.length > 1 || (rows.length && rows[0]?.side !== 'party')) return;
  const saved = s.health?.[refKey(ref)];
  const current = saved?.current ?? rows[0]?.hp ?? max;
  return { current: Math.max(0, Math.min(max, current)), max, temp: saved?.temp ?? 0 };
}

function project(c: Combatant, hp: Health): Combatant {
  const deathSaves = hp.current === 0 && !c.deathSaves?.lss ? c.deathSaves : undefined;
  if (c.hp === hp.current && c.maxHp === hp.max && c.tempHp === hp.temp && deathSaves === c.deathSaves) return c;
  return { ...c, hp: hp.current, maxHp: hp.max, tempHp: hp.temp, deathSaves };
}

export function changeHealth(s: InitiativeState, { ref, action }: { ref: CardRef; action: HealthAction }): InitiativeState {
  const max = maximum(ref);
  const old = max && healthOf(s, ref, max);
  const valid = healthAction(action);
  const hp = old && valid && applyHealth(old, valid);
  if (!hp) return s;
  const hit = valid.type === 'adjustHp' && valid.amount < 0 ? { before: old, damage: -valid.amount } : undefined;
  return writeHealth(s, ref, hp, hit);
}

export function writeHealth(s: InitiativeState, ref: CardRef, hp: Health, hit?: { before: Health; damage: number }): InitiativeState {
  return {
    ...s, health: { ...s.health, [refKey(ref)]: hp },
    combatants: s.combatants.map(c => {
      if (!sameRef(c.card, ref)) return c;
      const next = project(c, hp);
      return hit ? afterDamage(next, hit.before, hit.damage) : next;
    }),
  };
}

// Read the latest sheet when entering combat, including prepared encounters. Never change templates.
export function syncLocalHealth(s: InitiativeState, refreshSaved = false): InitiativeState {
  let health = s.health;
  let changed = false;
  // A lower maximum must stay effective even if increased again before the next fight.
  if (refreshSaved && health) {
    for (const [key, saved] of Object.entries(health)) {
      const split = key.indexOf(':');
      const scope = key.slice(0, split);
      if (scope !== 'vault' && scope !== 'library') continue;
      const max = maximum({ scope, id: key.slice(split + 1) });
      if (!max || max === saved.max) continue;
      if (!changed) health = { ...health };
      health[key] = { ...saved, max, current: Math.min(saved.current, max) };
      changed = true;
    }
  }
  const combatants = s.combatants.map(c => {
    const max = c.card && atTable(c, s.combatants) && maximum(c.card);
    const hp = c.card && max && healthOf(s, c.card, max);
    if (!hp || !c.card) {
      if (c.tempHp === undefined) return c;
      // An unavailable module cannot project HP. Keep the saved row until
      // its rules return. A remote sheet or duplicate token still detaches.
      const card = c.card && atTable(c, s.combatants) && tableCharacter(c.card);
      if (card && !systems.some(s => s.id === card.system)) return c;
      changed = true;
      return { ...c, tempHp: undefined };
    }
    const next = project(c, hp);
    const key = refKey(c.card);
    const saved = health?.[key];
    if (saved?.current !== hp.current || saved.temp !== hp.temp || saved.max !== hp.max) {
      health = { ...health, [key]: hp };
      changed = true;
    }
    if (next !== c) changed = true;
    return next;
  });
  return changed ? { ...s, health, combatants } : s;
}
