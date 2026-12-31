import type { InstalledTheme, SheetChoice } from '../../shared/sheetTheme';

// Only the GM window connects this to the adventure. Phones receive the resolved style.
export const sheetLibrary = $state<{
  themes: InstalledTheme[];
  choices: Record<string, SheetChoice>;
  save?: (system: string, choice: SheetChoice) => void;
}>({ themes: [], choices: {} });
