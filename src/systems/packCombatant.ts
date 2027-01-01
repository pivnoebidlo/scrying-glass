import type { Combatant } from '../modules/initiative/types';
import type { Entry } from '../shared/compendium';
import type { SystemPack } from '../shared/syspack';

// A signed modifier may be followed by detection notes. Never mistake a DC
// or an unsigned number in the description for an initiative bonus.
export function packCombatant(pack: SystemPack | undefined, entry: Entry, path: string): Partial<Combatant> | null {
  const rule = pack?.combatEntry;
  if (!rule || entry.type !== rule.type) return null;
  const value = entry.fields[rule.when];
  if (typeof value !== 'string' || !rule.values.includes(value.trim().toLowerCase())) return null;
  const integer = (key?: string) => {
    const n = key && entry.fields[key];
    return typeof n === 'number' && Number.isSafeInteger(n) ? n : null;
  };
  const raw = entry.fields[rule.initiative];
  const signed = typeof raw === 'string' ? /^[+\-−]\d+(?=$|\s|[;(])/.exec(raw.trim())?.[0] : undefined;
  const bonus = signed ? Number(signed.replace('−', '-')) : integer(rule.initiative);
  if (bonus === null || !Number.isSafeInteger(bonus)) return null;
  return {
    name: entry.title, bonus, maxHp: integer(rule.hp), ac: integer(rule.defence),
    entry: { path, title: entry.title, rank: integer(rule.rank), initiativeSkill: rule.skill },
  };
}
