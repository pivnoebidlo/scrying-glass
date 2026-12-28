import { die } from '../../shared/dice';
import { afterReset, type PlayerUsage } from '../../shared/players';
import type { RestRequest, RestRule } from '../../shared/rest';
import { isCharacter, LONG_REST, sheetResources, totalLevel, type Dnd5eCharacter } from './character';
import { featureKey, localFeatures } from './features';
import { mod } from './stats';

const diceKey = 'rest:hitDice';
export function hitDice(stats: Dnd5eCharacter, usage: PlayerUsage) {
  const total = totalLevel(stats);
  const spent = Math.min(total, usage[diceKey] ?? 0);
  // A multiclass sheet has one text field, so the player chooses the physical die.
  const sides = stats.classes.length === 1 && /^(?:1)?[dдк](6|8|10|12)$/i.exec(stats.hitDie?.trim() ?? '');
  return { total, spent, left: total - spent, sides: sides ? Number(sides[1]) : 12, con: mod(stats.abilities.con) };
}

export function recoveryKeys(stats: Dnd5eCharacter, long: boolean) {
  const keys = long ? [...(sheetResources(stats).resets[LONG_REST] ?? [])] : [];
  for (const f of localFeatures(stats)) {
    if (f.uses && (f.recovery === 'short' || (long && f.recovery === 'long'))) keys.push(featureKey(f.id));
  }
  return keys;
}

// Resolve only on input, so preview updates and submission use the same roll.
export function healingInput(text: string, previous?: { formula?: string; healing: number; faces: number[] }, roll = die) {
  const raw = text.trim();
  if (/^\d*$/.test(raw) && Number.isSafeInteger(Number(raw))) return { healing: Number(raw), faces: [] as number[] };
  const match = /^(\d+)\s*[dдкk]\s*(\d+)$/iu.exec(raw);
  const count = Number(match?.[1]);
  const sides = Number(match?.[2]);
  if (!(count >= 1 && count <= 100 && sides >= 2 && sides <= 1000)) return;
  const formula = count + 'd' + sides;
  if (previous?.formula === formula) return previous;
  const faces = Array.from({ length: count }, () => roll(sides));
  return { formula, faces, healing: faces.reduce((a, b) => a + b, 0) };
}

// A player-reported total already includes all modifiers. Never infer dice spent from HP.
export function restHealing(kind: RestRequest['kind'], rolls: number[], total: RestRequest['total'],
  left: number, sides: number, con: number | undefined, modern: boolean) {
  if (total !== undefined) {
    if (!total || kind !== 'short' || rolls.length || !Number.isSafeInteger(total.healing) || total.healing < 0 ||
        !Number.isInteger(total.dice) || total.dice < 0 || total.dice > left) return;
    return total;
  }
  if (rolls.length && (kind === 'long' || rolls.length > left || con == null)) return;
  if (rolls.some(r => !Number.isInteger(r) || r < 1 || r > sides)) return;
  return { healing: rolls.reduce((sum, r) => sum + Math.max(modern ? 1 : 0, r + (con ?? 0)), 0), dice: rolls.length };
}

export const restRule = (edition: string): RestRule => (stats, hp, usage, req) => {
  if (!isCharacter(stats) || req?.type !== 'rest' || !['short', 'long'].includes(req.kind) || !Array.isArray(req.rolls)) return;
  const modern = edition === 'dnd5e-2024';
  const long = req.kind === 'long';
  const dice = hitDice(stats, usage);
  if (req.before?.current !== hp.current || req.before.max !== hp.max || req.before.temp !== hp.temp || req.spent !== dice.spent) return;
  if (!hp.current && (modern || long)) return;
  const gain = restHealing(req.kind, req.rolls, req.total, dice.left, dice.sides, dice.con, modern);
  if (!gain) return;
  const spent = long ? (modern ? 0 : Math.max(0, dice.spent - Math.max(1, Math.floor(dice.total / 2)))) : dice.spent + gain.dice;
  const keys = recoveryKeys(stats, long);
  // Compare only the counters this rest will actually clear. An intervening spend requires a new preview.
  if (!Array.isArray(req.counters) || req.counters.length !== keys.length ||
      keys.some((key, i) => (usage[key] ?? 0) !== req.counters[i])) return;
  const next = afterReset(usage, [...keys, diceKey]);
  if (spent) next[diceKey] = spent;
  return { hp: long ? { ...hp, current: hp.max, temp: 0 } : { ...hp, current: Math.min(hp.max, hp.current + gain.healing) }, usage: next };
};
