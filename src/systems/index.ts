import { legacySheetEntry } from './legacyPacks';
// Ролевые системы: как читать блок stats карточки. Только чистые функции — используется и ядром, и окнами.
// Карточка неизвестной системы всё равно открывается: показывается общая часть и stats как «поле — значение».
// The systems come from the plugins (systems/plugins.ts) and the packs (systems/packs.ts adds them here).
import type { Card, CardKind, CombatStats } from '../shared/cards';
import { genericTracker, type TrackerDef } from './tracker';
import type { SystemPlugin } from './plugin';
import { PLUGINS } from './plugins';
import { NO_RESOURCES, type PlayerUsage, type SheetResources } from '../shared/players';
import { inventoryOf } from '../shared/inventory';
import type { CardImporter } from './importer';

export interface SystemDef {
  id: string;
  title: string;
  // Семейство: редакции одной игры (D&D 5e 2014 и 2024). Приключение показывает карточки и записи своего семейства.
  family: string;
  subtitle(stats: any, lang: string): string;
  // Число для сортировки (у D&D — показатель опасности).
  rank(stats: any): number | null;
  combat(stats: any): CombatStats;
  // Opt in to persistent current and temporary HP for local player characters.
  rest?: import('../shared/rest').RestRule;
  healthMax?(stats: unknown): number | undefined;
  // Пустой блок stats для новой карточки: у персонажа игрока — лист, у остальных — статблок.
  blank(kind?: CardKind): unknown;
  // Трекер инициативы: очерёдность, числа участника, состояния.
  tracker: TrackerDef;
  // A short name among the family's editions in lists («2014»); none — the title.
  short?: string;
  // What the system gives, a line under its title in Settings → Game systems.
  readonly about?: string;
  // What of the core the system uses (shared/features.ts); a plugin says it for the whole family.
  uses?: string[];
  sheetEntries?: string[];
  importers?: CardImporter[];
  inventory?: SystemPlugin['inventory'];
  // Stats of different shapes by the kind of card (D&D: a character's sheet, a stat block for the rest): changing
  // the kind to another shape starts the stats anew. None — one shape for every kind.
  shape?: { ofKind(kind: CardKind): string; ofStats(stats: unknown): string };
  // Only cards rendered in a SheetFrame can replace the default phone heading.
  supportsSheetTheme?(stats: unknown): boolean;
}

export const SYSTEMLESS = '@systemless';
export const systems: SystemDef[] = PLUGINS.flatMap((p) => p.systems);

// Семейства систем по порядку (для выбора системы приключения — группами).
// A plugin without systems of its own (an importer for a pack's family) has no family here: the pack brings it.
export const FAMILIES: { id: string; title: string }[] = PLUGINS.filter((p) => p.systems.length).map((p) => ({
  id: p.family,
  get title() {
    return p.title;
  },
}));

// Stable on-disk identity, even in a build without the original rules.
export const LEGACY_SYSTEM = 'dnd5e-2024';
export const LEGACY_EDITIONS: readonly string[] = [LEGACY_SYSTEM, 'dnd5e-2014'];

export const reservedSystemId = (id: string) =>
  id === SYSTEMLESS || LEGACY_EDITIONS.includes(id) || PLUGINS.some(p => p.systems.some(s => s.id === id));

// Отключённые в настройках системы (settings.json приложения, общие для всех хранилищ): их не предлагают при
// выборе, их карточки и встроенные записи не показываются. Ставит ядро из настроек, окна — из `vault.systemsOff`.
let off = new Set<string>();
export function setSystemsOff(list?: string[] | null): string[] {
  const known = (list ?? []).filter((id) => systems.some((s) => s.id === id));
  off = new Set(known);
  return [...off];
}
export const isEnabled = (id: string) => !off.has(id);
export const enabledSystems = () => systems.filter((s) => !off.has(s.id));
// The default system: the legacy one while it is on, else the first one turned on.
export const defaultSystem = () => (isEnabled(LEGACY_SYSTEM) && systems.some((s) => s.id === LEGACY_SYSTEM) ? LEGACY_SYSTEM : (enabledSystems()[0]?.id ?? SYSTEMLESS));

const unknown = (id: string): SystemDef => ({
  id,
  title: id,
  family: id,
  subtitle: () => id,
  rank: () => null,
  combat: () => ({ hp: null, ac: null, initiative: 0 }),
  blank: () => ({}),
  tracker: genericTracker,
});

export const systemOf = (id: string) => systems.find((s) => s.id === id) ?? unknown(id);

export const familyOf = (id: string) => systemOf(id).family;
export const usesOf = (id: string): string[] => systemOf(id).uses ?? PLUGINS.find((p) => p.family === familyOf(id))?.uses ?? [];
export const inventoryPlugin = (id: string) => {
  const system = systemOf(id);
  return system.inventory ?? PLUGINS.find(p => p.family === system.family)?.inventory;
};
export const hasInventory = (id: string): boolean => !!inventoryPlugin(id) || usesOf(id).includes('inventory');
export const inventoryEntryTypes = (id: string) => inventoryPlugin(id)?.itemTypes ?? ['item', 'equipment', 'consumable'];
export const legacyInventorySection = (id: string) => inventoryPlugin(id)?.legacySection;
export const sheetInventory = (card: Pick<Card, 'inventory' | 'stats' | 'system'>, usage: PlayerUsage = {}) =>
  Array.isArray(card.inventory) ? inventoryOf(card) : inventoryPlugin(card.system)?.legacy?.(card.stats, usage) ?? [];
export const pluginResources = (id: string, stats: unknown): SheetResources => PLUGINS.find((p) => p.family === familyOf(id))?.sheetResources?.(stats) ?? NO_RESOURCES;
// The types of entries a character sheet of the system names (a player opens them on the phone).
export const sheetEntryTypes = (id: string): string[] => systemOf(id).sheetEntries ?? PLUGINS.find((p) => p.family === familyOf(id))?.sheetEntries ?? [];
export const advancementFieldKeys = (id: string): string[] => PLUGINS.find((p) => p.family === familyOf(id))?.advancementFields ?? [];
export const nativeAdvancement = (id: string) => PLUGINS.find((p) => p.family === familyOf(id))?.characterAdvancement;
// The importers of characters of a system's family (D&D: Long Story Short).
export const importersOf = (id: string): CardImporter[] => systemOf(id).importers ?? PLUGINS.find((p) => p.family === familyOf(id))?.importers ?? [];

export const roomRulesFor = (id: string) => importersOf(id).find(i => i.id === 'lss')?.roomRules;

export const trustedSheetEntry = (id: string, type: string) => legacySheetEntry(id, type)
  || PLUGINS.some(p => p.systems.some(s => s.id === id) && p.sheetEntries?.includes(type));
