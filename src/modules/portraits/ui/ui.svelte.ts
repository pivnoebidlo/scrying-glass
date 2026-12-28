import type { CardRef } from '../../../shared/cards';
import type { AppState } from '../../../shared/types';
import { openTab } from '../../../renderer/lib/nav';
import { bestiary } from '../../bestiary/ui/cards.svelte';

const context = (app: AppState) => JSON.stringify([app.vault.root, app.adventures.current]);

// Keep the sheet when switching tabs, but never carry it across vaults or adventures.
export const ui = $state({
  group: 'all', search: '',
  sheet: null as { ref: CardRef; context: string } | null,
});

export function currentSheet(app: AppState) {
  return ui.sheet?.context === context(app) ? ui.sheet.ref : null;
}

export function openSheet(app: AppState, ref: CardRef) {
  bestiary.peeked = null;
  ui.sheet = { context: context(app), ref: { ...ref } };
  openTab('portraits');
}
