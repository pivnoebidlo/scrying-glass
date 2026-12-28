// Pathfinder 2e is a pack (content/pf2e-core/): only what a pack can't describe stays code here — reading a Pathbuilder
// export, and what of a sheet the phone links to the compendium. The name is Paizo's trademark, used under their
// Community Use Policy; the rules come under the ORC License (shared/about.ts CREDITS).
import type { SystemPlugin } from '../plugin';
import { t } from '../../shared/i18n';
import { pathbuilderImporter } from './pathbuilder';
import { inventoryOf, MAX_QUANTITY } from '../../shared/inventory';

export const pf2ePlugin: SystemPlugin = {
  family: 'pf2e',
  get title() {
    return t('pf2e.title');
  },
  systems: [],
  sheetEntries: ['pf2e-spell', 'pf2e-feat', 'pf2e-action', 'pf2e-ability'],
  advancementFields: [
    'level', 'perception', 'skills', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'ac', 'fort', 'ref', 'will', 'hp',
    'speed', 'class_dc', 'strikes', 'spell_text', 'feat_text', 'focus_max',
    ...Array.from({ length: 10 }, (_, i) => `slot${i + 1}_max`),
  ],
  inventory: {
    itemTypes: ['pf2e-item'],
    legacySection: 'consumables',
    // Package v9 kept stocked quantities in the sheet and spent units in the vault.
    legacy(stats, usage) {
      const rows = (stats as { consumables?: unknown } | null)?.consumables;
      if (!Array.isArray(rows)) return [];
      return inventoryOf({ inventory: rows.flatMap((row, i) => {
        if (typeof row?.name !== 'string' || !Number.isInteger(row.stock) || row.stock < 0 || row.stock > MAX_QUANTITY) return [];
        const id = typeof row._id === 'string' ? row._id : `legacy-${i}`;
        const spent = usage[`consumables:stock:${id}`] ?? 0;
        return [{ id, name: row.name, quantity: Math.max(0, row.stock - spent) }];
      }) });
    },
  },
  content: ['pf2e-core'],
  importers: [pathbuilderImporter],
};
