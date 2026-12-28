import type { Card } from './cards';

export interface InventoryItem {
  id: string;
  name: string;
  quantity: number;
  equipped?: boolean;
  description?: string;
}

export type InventoryAction =
  | { type: 'inventoryAdd'; name: string; quantity: number }
  | { type: 'inventoryStep'; id: string; by: -1 | 1 }
  | { type: 'inventoryEquip'; id: string; equipped: boolean }
  | { type: 'inventoryCoins'; wallet?: 'sg'; coin: string; delta: number }
  | { type: 'inventoryDescribe'; id: string; before: string; description: string }
  | { type: 'inventoryRemove'; id: string };

export const MAX_DESCRIPTION = 1500;
export const MAX_QUANTITY = 9999;
export const MAX_ITEM_NAME = 120;
const MAX_ITEMS = 200;
const cleanName = (s: string) => s.replace(/\p{Cc}/gu, ' ').trim().replace(/\s+/gu, ' ').slice(0, MAX_ITEM_NAME);
const validQuantity = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_QUANTITY;

export function inventoryAction(raw: unknown): InventoryAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  if (a['type'] === 'inventoryAdd' && typeof a['name'] === 'string' && validQuantity(a['quantity']) && a['quantity'] > 0) {
    const name = cleanName(a['name']);
    if (name) return { type: 'inventoryAdd', name, quantity: a['quantity'] };
  }
  if (a['type'] === 'inventoryCoins' && (a['wallet'] === undefined || a['wallet'] === 'sg') && typeof a['coin'] === 'string' && typeof a['delta'] === 'number' &&
      Number.isSafeInteger(a['delta']) && a['delta'] !== 0 && Math.abs(a['delta']) <= 999999)
    return { type: 'inventoryCoins', coin: a['coin'], delta: a['delta'], ...(a['wallet'] === 'sg' ? { wallet: 'sg' as const } : {}) };
  const id = a['id'];
  if (typeof id !== 'string' || !id || id.length > 64) return null;
  if (a['type'] === 'inventoryEquip' && typeof a['equipped'] === 'boolean') return { type: 'inventoryEquip', id, equipped: a['equipped'] };
  if (a['type'] === 'inventoryDescribe' && typeof a['before'] === 'string' && a['before'].length <= MAX_DESCRIPTION &&
      typeof a['description'] === 'string' && a['description'].length <= MAX_DESCRIPTION)
    return { type: 'inventoryDescribe', id, before: a['before'], description: a['description'].trim() };
  if (a['type'] === 'inventoryRemove') return { type: 'inventoryRemove', id };
  if (a['type'] === 'inventoryStep' && (a['by'] === 1 || a['by'] === -1)) return { type: 'inventoryStep', id, by: a['by'] };
  return null;
}

export function inventoryOf(card: Pick<Card, 'inventory'>): InventoryItem[] {
  if (!Array.isArray(card.inventory)) return [];
  return card.inventory.slice(0, MAX_ITEMS).flatMap((item) =>
    typeof item?.id === 'string' && item.id.length <= 64 && typeof item.name === 'string' && item.name.trim() && validQuantity(item.quantity)
      ? [{ id: item.id, name: cleanName(item.name), quantity: item.quantity,
        ...(typeof item.description === 'string' && item.description ? { description: item.description.slice(0, MAX_DESCRIPTION) } : {}),
        ...(item.equipped === true && item.quantity ? { equipped: true } : {}) }]
      : []);
}

export function changeItems(items: InventoryItem[], action: InventoryAction, newId: () => string): InventoryItem[] | null {
  if (action.type === 'inventoryCoins') return null;
  const i = action.type === 'inventoryAdd'
    ? items.findIndex((item) => item.name.toLowerCase() === action.name.toLowerCase())
    : items.findIndex((item) => item.id === action.id);
  const item = items[i];
  if (!item) {
    if (action.type !== 'inventoryAdd' || items.length >= MAX_ITEMS) return null;
    return [...items, { id: newId(), name: action.name, quantity: action.quantity }];
  }
  if (action.type === 'inventoryDescribe') {
    if ((item.description ?? '') !== action.before) return null;
    return items.map((row, index) => index === i ? { ...row, description: action.description } : row);
  }
  if (action.type === 'inventoryEquip') {
    if (action.equipped && !item.quantity) return null;
    return items.map((row, index) => index === i ? { ...row, equipped: action.equipped } : row);
  }
  if (action.type === 'inventoryRemove') return items.filter((_, index) => index !== i);
  const quantity = item.quantity + (action.type === 'inventoryStep' ? action.by : action.quantity);
  if (!validQuantity(quantity)) return null;
  return items.map((row, index) => index === i ? { ...row, quantity, ...(row.equipped && !quantity ? { equipped: false } : {}) } : row);
}
