import type { RoomDetails } from '../../shared/lssRoom';
import type { Dnd5eCharacter } from './character';

type Casting = NonNullable<Dnd5eCharacter['spellcasting']>;

// Keep structured LSS names intact. A local list can also be free-form Markdown.
export function phoneSpellLevels(casting: Casting, linked: boolean, details?: Pick<RoomDetails, 'slots' | 'spells'>) {
  const prepared = details?.spells;
  const levels = new Set([
    ...(prepared ? prepared.map(s => String(s.level)) : Object.keys(casting.spells)),
    ...(linked ? (details?.slots ?? []).map(s => String(s.level)) : Object.keys(casting.slots)),
  ]);
  return [...levels].sort((a, b) => Number(a) - Number(b)).map(level => {
    const text = prepared ? '' : casting.spells[level]?.trim() ?? '';
    const rich = /[*_`#\[\]<>|~\\]|^[ \t]*(?:[-+>]|\d+\.)\s/m.test(text);
    const names = prepared ? prepared.filter(s => String(s.level) === level).map(s => s.name)
      : text.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
    const slots = details?.slots?.filter(s => String(s.level) === level) ?? [];
    const amount = linked ? 0 : casting.slots[level] ?? 0;
    return { level, names, markdown: rich ? text : '', slots, amount };
  }).filter(row => row.names.length || row.markdown || row.slots.length || row.amount > 0);
}
