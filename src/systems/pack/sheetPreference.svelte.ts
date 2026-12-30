import { SvelteMap } from 'svelte/reactivity';
import { readSheetTheme, type InstalledTheme, type SheetTheme } from '../../shared/sheetTheme';

// The phone has no vault path. It can keep a separate choice for each linked character.
export const sheetLibrary = $state<{ scope: string; themes: InstalledTheme[] }>({ scope: '', themes: [] });
type Choice = { selected: string; custom?: SheetTheme };
const overrides = new SvelteMap<string, Choice>();
export const preferenceKey = (system: string, card: string) =>
  'sg.sheet.style.' + JSON.stringify([sheetLibrary.scope || card, system]);

export function sheetPreference(key: string): Choice {
  const local = overrides.get(key);
  if (local) return local;
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (typeof value?.selected === 'string') return { selected: value.selected, custom: readSheetTheme(value.custom) };
  } catch {
    // Invalid settings or persistent storage disabled.
  }
  return { selected: 'pack' };
}

export function setPreference(key: string, choice: Choice) {
  overrides.set(key, choice);
  try {
    localStorage.setItem(key, JSON.stringify(choice));
  } catch {
    // Keep the choice for this session.
  }
}
