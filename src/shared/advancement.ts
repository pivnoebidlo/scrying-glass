import type { CardRef } from './cards';
import type { FieldDef, Loc, PackStats } from './syspack';

type Cell = string | number;
export interface AdvancementObject { [key: string]: AdvancementValue }
export type AdvancementValue = Cell | AdvancementObject | AdvancementValue[] | null;
export interface AdvancementField {
  key: string;
  title: Loc;
  optional?: boolean;
  normalize(value: unknown): AdvancementValue | undefined;
  display?(value: AdvancementValue, lang: string, other: AdvancementValue): string;
}
export interface AdvancementChange {
  key: string;
  before: AdvancementValue;
  after: AdvancementValue;
}

export interface AdvancementStatus {
  id: string;
  status: 'pending' | 'accepted' | 'returned';
  changes: AdvancementChange[];
  comment?: string;
}

export interface AdvancementRequest extends AdvancementStatus {
  ref: CardRef;
  name: string;
  system: string;
  lang: string;
  relay?: true;
}

export type AdvancementReview = 'accepted' | 'returned';
export type AdvancementResult = 'ok' | 'conflict' | 'unavailable';

export const advancementRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const record = advancementRecord;
const same = (a: AdvancementValue, b: AdvancementValue) => JSON.stringify(a) === JSON.stringify(b);

export function numberIn(value: unknown, min = -9999, max = 9999): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

// Keep the values the mobile editor understands. Old list rows may have extra metadata.
function packValue(field: FieldDef, value: unknown): AdvancementValue | undefined {
  if (field.type === 'number') return numberIn(value, field.min, field.max) ? value : undefined;
  if (field.type === 'text' || field.type === 'textarea') return typeof value === 'string' && value.length <= 8000 ? value : undefined;
  if (field.type !== 'list' || !Array.isArray(value) || value.length > 100) return undefined;
  const rows: Record<string, Cell>[] = [];
  for (const raw of value) {
    if (!record(raw)) return undefined;
    const row: Record<string, Cell> = {};
    for (const { key, type, max } of field.columns ?? []) {
      const cell = raw[key];
      if (cell === undefined) continue;
      if (type === 'number' || type === 'dots') {
        if (!numberIn(cell, type === 'dots' ? 0 : undefined, max)) return undefined;
      } else if (typeof cell !== 'string' || cell.length > 2000) return undefined;
      row[key] = cell;
    }
    rows.push(row);
  }
  return rows;
}

export function packAdvancementField(field: FieldDef): AdvancementField {
  return { key: field.key, title: field.title, optional: !!field.auto, normalize: (value) => packValue(field, value) };
}

function valueOf(field: AdvancementField, value: unknown): AdvancementValue | undefined {
  return value === undefined || value === null ? null : field.normalize(value);
}

function draftValue(field: AdvancementField, stats: PackStats): unknown {
  const [key, nested] = field.key.split('.') as [string, string?];
  const group = stats[key];
  return nested ? (record(group) ? group[nested] : undefined) : group;
}

function currentValue(field: AdvancementField, stats: PackStats): AdvancementValue {
  return valueOf(field, draftValue(field, stats)) ?? null;
}

function setValue(stats: PackStats, path: string, value: AdvancementValue) {
  const [key, nested] = path.split('.') as [string, string?];
  const present = stats[key];
  const group = nested ? { ...(record(present) ? present : {}) } : stats;
  const target = nested ?? key;
  if (value === null) delete group[target];
  else group[target] = value;
  if (nested) stats[key] = group;
}

export function advancementChanges(fields: AdvancementField[], base: PackStats, next: PackStats): AdvancementChange[] {
  return fields.flatMap((field) => {
    const before = currentValue(field, base);
    const after = valueOf(field, draftValue(field, next));
    return after === undefined || (after === null && !field.optional) || same(before, after) ? [] : [{ key: field.key, before, after }];
  });
}

export function invalidAdvancementFields(fields: AdvancementField[], base: PackStats, next: PackStats): AdvancementField[] {
  return fields.filter((field) => {
    const before = draftValue(field, base);
    const after = draftValue(field, next);
    if (JSON.stringify(before) === JSON.stringify(after)) return false;
    const value = valueOf(field, after);
    return value === undefined || (value === null && !field.optional);
  });
}
export function readAdvancement(raw: unknown, fields: AdvancementField[], stats?: PackStats): AdvancementChange[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > fields.length) return null;
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const changes: AdvancementChange[] = [];
  for (const entry of raw) {
    if (!record(entry) || typeof entry['key'] !== 'string') return null;
    const key = entry['key'];
    const field = byKey.get(key);
    if (!field || !Object.hasOwn(entry, 'before') || !Object.hasOwn(entry, 'after')) return null;
    byKey.delete(key);
    const before = valueOf(field, entry['before']);
    const after = valueOf(field, entry['after']);
    if (before === undefined || after === undefined || (after === null && !field.optional) || same(before, after) || (stats && !same(before, currentValue(field, stats)))) return null;
    changes.push({ key, before, after });
  }
  return changes;
}

// A submitted change may coexist with independent edits. Accepting an already applied change is safe on retry.
export function applyAdvancement(fields: AdvancementField[], stats: PackStats, changes: AdvancementChange[]): PackStats | null {
  const byKey = new Map(fields.map((field) => [field.key, field]));
  const updated = { ...stats };
  for (const { key, before, after } of changes) {
    const field = byKey.get(key);
    if (!field) return null;
    const proposed = valueOf(field, after);
    if (proposed === undefined || (proposed === null && !field.optional)) return null;
    const current = currentValue(field, stats);
    if (!same(current, before) && !same(current, proposed)) return null;
    setValue(updated, key, proposed);
  }
  return updated;
}

export function rebaseAdvancement(fields: AdvancementField[], stats: PackStats, changes: AdvancementChange[]): PackStats | null {
  const current = new Map(fields.map((f) => [f.key, currentValue(f, stats)]));
  return applyAdvancement(fields, stats, changes.map((change) => ({ ...change, before: current.get(change.key) ?? null })));
}
