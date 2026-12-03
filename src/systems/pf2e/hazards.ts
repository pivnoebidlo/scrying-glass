import type { Combatant } from '../../modules/initiative/types';
import type { Entry, FieldValue } from '../../shared/compendium';

const integer = (value: FieldValue | undefined) => typeof value === 'number' && Number.isSafeInteger(value) ? value : null;

export function hazardCombatant(entry: Entry, path: string): Partial<Combatant> | null {
  const { complexity, stealth, hp, ac, level } = entry.fields;
  if (entry.type !== 'pf2e-hazard' || typeof complexity !== 'string' || !['complex', 'сложная'].includes(complexity.trim().toLowerCase())) return null;

  // Package v8 renders the initiative modifier at the start of this field, before any detection notes.
  const signed = typeof stealth === 'string' ? /^[+\-−]\d+(?=$|\s|[;(])/.exec(stealth.trim())?.[0] : undefined;
  const bonus = signed ? Number(signed.replace('−', '-')) : null;
  if (bonus === null || !Number.isSafeInteger(bonus)) return null;

  return {
    name: entry.title,
    bonus,
    maxHp: integer(hp),
    ac: integer(ac),
    entry: { path, title: entry.title, rank: integer(level), initiativeSkill: { en: 'Stealth', ru: 'Скрытность' } },
  };
}
