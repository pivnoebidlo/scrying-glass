import type { SheetUsage } from '../../renderer/lib/sheetusage.svelte';
import { resolveSheetStyle, type InstalledTheme, type SheetChoice, type SheetTheme } from '../../shared/sheetTheme';

// Only the GM window connects this to the adventure. Phones receive the resolved style.
export const sheetLibrary = $state<{
  themes: InstalledTheme[];
  choices: Record<string, SheetChoice>;
  browse?: (system: string) => void;
  save?: (system: string, choice: SheetChoice) => void;
}>({ themes: [], choices: {} });

export function sheetStyleFor(system: string, original: SheetTheme | undefined, host: SheetUsage | null, draft: boolean) {
  if (draft) return { selected: 'pack', theme: original };
  if (host?.player) return { selected: 'pack', theme: host.playerTheme };
  return resolveSheetStyle(sheetLibrary.choices[system], original, sheetLibrary.themes, system);
}
