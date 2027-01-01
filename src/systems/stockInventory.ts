import { inventoryOf, MAX_QUANTITY } from '../shared/inventory';
import type { SystemPlugin } from './plugin';

// Old stock lists keep quantities on the sheet and spent units in the vault.
// A saved shared inventory takes precedence, so usage is only subtracted once.
export function stockInventory(itemTypes: string[], section?: string): NonNullable<SystemPlugin['inventory']> {
  if (!section) return { itemTypes };
  return {
    itemTypes,
    legacySection: section,
    legacy(stats, usage) {
      const rows = (stats as Record<string, unknown> | null)?.[section];
      if (!Array.isArray(rows)) return [];
      return inventoryOf({ inventory: rows.flatMap((row, i) => {
        if (typeof row?.name !== 'string' || !Number.isInteger(row.stock) || row.stock < 0 || row.stock > MAX_QUANTITY) return [];
        const id = typeof row._id === 'string' ? row._id : `legacy-${i}`;
        const spent = usage[`${section}:stock:${id}`] ?? 0;
        return [{ id, name: row.name, quantity: Math.max(0, row.stock - spent) }];
      }) });
    },
  };
}
