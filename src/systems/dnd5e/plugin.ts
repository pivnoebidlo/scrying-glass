// D&D 5e as a system plugin: the 2024 and 2014 editions of one family.
import type { SystemDef } from '..';
import type { SystemPlugin } from '../plugin';
import { t } from '../../shared/i18n';
import * as statblock from './stats';
import * as character from './character';
import { restRule } from './rest';
import { dndTracker } from './tracker';
import { ENTRY_SUBTITLES, ENTRY_TYPES } from './entries';
import { lssImporter } from './importer';
import { characterAdvancement } from './advancement';

// Two shapes of stats: a stat block (monsters, NPCs) and a player character's sheet.
const dnd = (id: 'dnd5e-2024' | 'dnd5e-2014', title: string, short: string): SystemDef => ({
  id,
  title,
  short,
  get about() {
    return t(`adv.about.${id}`);
  },
  family: 'dnd5e',
  subtitle: (s, lang) => (character.isCharacter(s) ? character.characterSubtitle(s) : statblock.subtitle(s, lang)),
  rank: (s) => (character.isCharacter(s) ? character.totalLevel(s) : (s as statblock.Dnd5eStats).cr),
  combat: (s) => (character.isCharacter(s) ? character.characterCombat(s) : statblock.combatStats(s)),
  blank: (kind) => (kind === 'character' ? character.blankCharacter() : statblock.blankStats()),
  rest: restRule(id),
  healthMax: stats => character.isCharacter(stats) ? stats.hpMax : undefined,
  tracker: dndTracker,
  supportsSheetTheme: character.isCharacter,
  shape: { ofKind: (kind) => (kind === 'character' ? 'sheet' : 'block'), ofStats: (s) => (character.isCharacter(s) ? 'sheet' : 'block') },
});

export const dnd5ePlugin: SystemPlugin = {
  family: 'dnd5e',
  title: 'D&D 5e',
  systems: [dnd('dnd5e-2024', 'D&D 5e (2024)', '2024'), dnd('dnd5e-2014', 'D&D 5e (2014)', '2014')],
  // Adventures from before the choice of systems are D&D.
  legacy: 'dnd5e-2024',
  uses: ['worldtime', 'names', 'npc', 'tavern', 'settlement', 'hooks'],
  sheetEntries: ['spell'],
  sheetResources: character.sheetResources,
  characterAdvancement: { fields: characterAdvancement, enabled: character.isCharacter },
  inventory: { itemTypes: ['item'], equip: true, adjustCoins: character.adjustCoins },
  entryTypes: ENTRY_TYPES,
  entrySubtitle: ENTRY_SUBTITLES,
  importers: [lssImporter],
  // The SRD 5.1 and 5.2.1: creatures and compendium books (content/dnd5e-srd/).
  content: ['dnd5e-srd'],
};
