import { sheetLibrary } from '../../systems/pack/sheetPreference.svelte';
// Состояние окна: копия состояния ядра, которая обновляется при каждом изменении.
import { setHotkeys, trackHotkeys } from '../../shared/hotkeys';
import type { DisplayInfo, DisplayTargets } from '../../shared/api';
import type { AppState } from '../../shared/types';
import { setRoleNames } from '../../shared/vault';
import { adventureTheme } from '../../shared/adventures';
import { setSystemsOff } from '../../systems';
import { registerPacks } from '../../systems/packs';
import { applyLang } from './i18n.svelte';

class Store {
  // Снимок состояния ядра. Целиком заменяется при каждом изменении, поэтому без глубокой реактивности.
  state = $state.raw<AppState>(null!);
  displays = $state.raw<DisplayInfo[]>([]);
  displayTargets = $state.raw<DisplayTargets | null>(null);
  displayOpen = $derived(this.displayTargets !== null);
}

export const store = new Store();

export const dispatch = window.api.dispatch;
// Hints with hotkeys (shared/hotkeys.ts) follow the GM's own combos.
trackHotkeys(() => void store.state.vault?.hotkeys);


// The control window's theme: <html data-theme>, read by renderer/lib/theme.css; remembered by the window so the
// next launch starts in it before the state arrives (control/main.ts).
export function applyTheme(theme: string) {
  document.documentElement.dataset['theme'] = theme;
  try {
    localStorage.setItem('theme', theme);
  } catch {
    /* not remembered — the state sets it a moment later */
  }
  titleBarColors();
}

// The system buttons over the corner of the window (Windows, Linux: window.api.frame 'overlay') take the colours of
// the theme — sent when they change (the state comes after every action), and when the system theme does («auto»).
let sentColors = '';
function titleBarColors() {
  if (window.api.frame !== 'overlay') return;
  const css = getComputedStyle(document.documentElement);
  const colors = { color: css.getPropertyValue('--bg-secondary').trim(), symbolColor: css.getPropertyValue('--text-normal').trim() };
  const key = `${colors.color} ${colors.symbolColor}`;
  if (key === sentColors || !colors.color) return;
  sentColors = key;
  window.api.setTitleBarColors(colors);
}
if (typeof window !== 'undefined' && window.matchMedia)
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => titleBarColors());

// Загружает начальное состояние и подписывается на изменения. Вызывается до монтирования интерфейса.
export async function connect(opts: { displays?: boolean } = {}) {
  // Названия папок ролей нужны folderRole() и прочим функциям shared/vault.ts — ставим их до нового состояния.
  const apply = (s: AppState) => {
    setRoleNames(s.vault.roles);
    // System packs before the systems turned off: those may be packs too.
    registerPacks(s.vault.systems);
    const path = s.adventures.current;
    sheetLibrary.choices = s.adventures.sheetStyles?.[path ?? ''] ?? {};
    sheetLibrary.save = opts.displays
      ? (system, choice) => void dispatch('adventures', 'setSheetStyle', { path, system, choice: $state.snapshot(choice) })
      : undefined;
    sheetLibrary.themes = s.vault.sheetThemes ?? [];
    setSystemsOff(s.vault.systemsOff);
    setHotkeys(s.vault.hotkeys);
    applyLang(s.vault.lang);
    // The open adventure may have a theme of its own.
    applyTheme(adventureTheme(s.adventures) ?? s.vault.theme);
    store.state = s;
  };
  window.api.onState(apply);
  apply(await window.api.getState());

  window.api.onDisplayStatus((targets) => (store.displayTargets = targets));
  store.displayTargets = await window.api.getDisplayStatus();

  if (opts.displays) {
    const refresh = async () => (store.displays = await window.api.listDisplays());
    window.api.onDisplaysChanged(refresh);
    await refresh();
  }
}
