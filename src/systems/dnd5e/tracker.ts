// Трекер инициативы в D&D: к20 + бонус, хиты и КД, состояния из правил.
import { die } from '../../shared/dice';
import type { TrackerDef } from '../tracker';
import { t } from '../../shared/i18n';
import { conditionEntry, conditionId, conditionList } from './conditions';

export const dndTracker: TrackerDef = {
  concentration: {
    name: () => t('dnd.cond.concentration'),
    is: name => conditionId(name) === 'concentration',
    breaks: (name, remote) => ['incapacitated', 'unconscious', 'paralyzed', 'petrified', 'stunned'].includes(remote ? name : conditionId(name) ?? ''),
    prompt: dc => t('dnd.cond.concentration') + ' · ' + t('dnd.focus.save', { dc }),
    dc: (damage, system) => Math.min(system === 'dnd5e-2024' ? 30 : Infinity, Math.max(10, Math.floor(damage / 2))),
  },
  deathSaves: {
    damage(previous, before, damage, alreadyCounted) {
      // Overflow belongs to a single hit. HP itself stays at zero for healing and future attacks.
      if ((previous?.failure === 3 && !alreadyCounted) || damage <= 0 || before.max <= 0) return previous;
      const excess = damage - before.temp - before.current;
      if (excess >= before.max) return { ...previous, success: 0, failure: 3, excess, massive: true };
      if (before.current > 0 && excess <= 0) return previous;
      const stable = previous?.success === 3;
      const saves = stable ? { ...previous, success: 0, failure: 0 } : previous ?? { success: 0, failure: 0 };
      const failure = before.current === 0 && !alreadyCounted ? saves.failure + 1 : saves.failure;
      return { ...saves, failure, excess: Math.max(0, excess) };
    },
    mark(row, track, mark) {
      if ((track !== 'success' && track !== 'failure') || !Number.isInteger(mark) || mark < 1 || mark > 3) return;
      if (row.side !== 'party' || row.hp !== 0) return;
      const saves = row.deathSaves ?? { success: 0, failure: 0 };
      const other = track === 'success' ? 'failure' : 'success';
      if (saves[other] === 3 && saves[track] < mark) return;
      const value = saves[track] === mark ? mark - 1 : mark;
      const deathSaves = { ...saves, [track]: value };
      if (deathSaves.failure < 3) delete deathSaves.massive;
      return deathSaves;
    },
  },
  // Labels are getters: they follow the interface language.
  init: {
    get label() {
      return t('dnd.tr.init');
    },
    get title() {
      return t('dnd.initiative');
    },
  },
  bonus: {
    get label() {
      return t('dnd.tr.bonus');
    },
    get short() {
      return t('dnd.tr.bonusShort');
    },
    get title() {
      return t('dnd.tr.bonusTitle');
    },
  },
  roll: {
    get label() {
      return t('dnd.tr.roll');
    },
    get title() {
      return t('dnd.tr.rollTitle');
    },
    value: (b) => die(20) + b,
  },
  conditions: {
    get label() {
      return t('dnd.tr.conditions');
    },
    get list() {
      return conditionList();
    },
    free: false,
    entry: conditionEntry,
    id: conditionId,
  },
  fields: [
    {
      key: 'hp',
      get label() {
        return t('dnd.hp');
      },
      get title() {
        return t('dnd.maxHp');
      },
      get: (c) => c.maxHp,
      set: (v) => ({ maxHp: v, hp: v }),
    },
    {
      key: 'ac',
      get label() {
        return t('dnd.ac');
      },
      get title() {
        return t('dnd.armorClass');
      },
      get: (c) => c.ac,
      set: (v) => ({ ac: v }),
    },
  ],
  fromCard: (s) => ({ maxHp: s.hp, hp: s.hp, ac: s.ac, bonus: s.initiative }),
};
