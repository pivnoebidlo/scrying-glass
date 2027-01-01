// Что система говорит трекеру инициативы: как называется очерёдность и чем её определить, какие числа у участника,
// какие состояния предлагать. Только чистые функции — нужно и ядру (бросок за NPC), и окнам.
import type { CombatStats } from '../shared/cards';
import type { Combatant } from '../modules/initiative/types';
import { die } from '../shared/dice';
import { t } from '../shared/i18n';

// Число участника, которое вводится при быстром добавлении и в заготовке боя («Хиты», «КД», «Физ.»).
export interface CombatField {
  key: string;
  label: string;
  title: string;
  get(c: Combatant): number | null;
  set(v: number | null, c?: Combatant): Partial<Combatant>;
}

export interface TrackerDef {
  concentration?: {
    name: () => string;
    is: (name: string) => boolean;
    breaks: (name: string, remote?: boolean) => boolean;
    dc: (damage: number, system: string) => number;
    prompt: (dc: number) => string;
  };
  deathSaves?: {
    damage(saves: Combatant['deathSaves'], before: import('../shared/health').Health,
      damage: number, alreadyCounted: boolean): Combatant['deathSaves'];
    mark(row: Combatant, track: 'success' | 'failure', mark: number): Combatant['deathSaves'];
  };
  // Столбец очерёдности («Иниц.»).
  init: { label: string; title: string };
  // Бонус очерёдности: подпись в заготовке и кратко в строке участника.
  // from — the key of a field that sets the bonus (Mausritter: DEX): no separate input, shown without a sign.
  bonus: { label: string; short: string; title: string; from?: string };
  // Кнопка «Бросить за NPC»: результат для участника с этим бонусом.
  // none — nothing to roll (Forged in the Dark has no initiative): no button.
  roll: { label: string; title: string; value(bonus: number): number; none?: boolean };
  // Состояния: готовый список (у D&D) или свободный ввод (аспекты Fate).
  // add — the placeholder of the free input ("+ aspect" by default).
  // valued — the conditions that carry a number («Frightened 2»): stored in the same string, − / + change it.
  conditions: { label: string; list: string[]; free: boolean; add?: string; entry?(c: string): string[]; id?(name: string): string | undefined; valued?: string[] };
  fields: CombatField[];
  // Участник из карточки: всё, кроме имени, стороны и картинки.
  fromCard(combat: CombatStats): Partial<Combatant>;
}

// A condition with a number: «Frightened 2» → { name: 'Frightened', value: 2 } (no number — value null).
export function conditionValue(c: string): { name: string; value: number | null } {
  const m = /^(.*\S)\s+(\d+)$/.exec(c);
  return m ? { name: m[1]!, value: Number(m[2]) } : { name: c, value: null };
}

// Toggle the exact stored string, including a numeric level or a label
// saved before a language change. Concentration has its own control.
export function conditionChoices(tracker: TrackerDef, current: string[]) {
  const { list, valued, id } = tracker.conditions;
  const key = (name: string) => id?.(name) ?? name;
  const active = new Map(current.map(value => {
    const parsed = conditionValue(value);
    return [key(valued?.includes(parsed.name) ? parsed.name : value), value];
  }));
  return [...new Set(list)].filter(label => !tracker.concentration?.is(label)).map(label => ({
    label,
    selected: active.has(key(label)),
    condition: active.get(key(label)) ?? (valued?.includes(label) ? label + ' 1' : label),
  }));
}

// Числа участника из полей (нет значения — по умолчанию системы). Поля применяются по очереди: дорожки стресса
// одного участника складываются, а не затирают друг друга.
export function fromFields(fields: CombatField[], values: Record<string, number | null>, c?: Combatant): Partial<Combatant> {
  const out: Partial<Combatant> = {};
  for (const f of fields) Object.assign(out, f.set(values[f.key] ?? null, { ...c, ...out } as Combatant));
  return out;
}

// The tracker of a system the app doesn't know: d20 + bonus, hit points and defence, conditions typed freely.
export const genericTracker: TrackerDef = {
  init: {
    get label() {
      return t('sys.tr.init');
    },
    get title() {
      return t('sys.tr.initiative');
    },
  },
  bonus: {
    get label() {
      return t('sys.tr.bonus');
    },
    get short() {
      return t('sys.tr.bonusShort');
    },
    get title() {
      return t('sys.tr.bonusTitle');
    },
  },
  roll: {
    get label() {
      return t('sys.tr.roll');
    },
    get title() {
      return t('sys.tr.rollTitle');
    },
    value: (b) => die(20) + b,
  },
  conditions: {
    get label() {
      return t('sys.tr.conditions');
    },
    list: [],
    free: true,
  },
  fields: [
    {
      key: 'hp',
      get label() {
        return t('sys.tr.hp');
      },
      get title() {
        return t('sys.tr.maxHp');
      },
      get: (c) => c.maxHp,
      set: (v) => ({ maxHp: v, hp: v }),
    },
    {
      key: 'ac',
      get label() {
        return t('sys.tr.def');
      },
      get title() {
        return t('sys.tr.defence');
      },
      get: (c) => c.ac,
      set: (v) => ({ ac: v }),
    },
  ],
  fromCard: (s) => ({ maxHp: s.hp, hp: s.hp, ac: s.ac, bonus: s.initiative }),
};
