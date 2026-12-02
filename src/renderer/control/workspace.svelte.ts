// Раскладка окна управления: открытые вкладки, боковая панель, настройки. Живёт только в окне,
// в ядро не попадает. Вкладки и боковая панель запоминаются между запусками.
import type { ModuleId } from '../../shared/types';
import { moduleId } from '../../shared/oldstate';
import { controlContributions } from '../lib/registry';
import { store } from '../lib/store.svelte';
import { provideNav } from '../lib/nav';

const KEY = 'sg.workspace';

interface Saved {
  tabs: ModuleId[];
  active: ModuleId | null;
  sidebar: ModuleId | null;
  sidebarOpen: boolean;
  panelOpen: boolean;
  displayId: number | null;
  mapDisplayId: number | null;
  screenClosed: string[];
}

const known = new Set<string>(controlContributions.map((c) => c.id));

function load(): Partial<Saved> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}

class Workspace {
  tabs = $state<ModuleId[]>([]);
  active = $state<ModuleId | null>(null);
  sidebar = $state<ModuleId | null>(null);
  sidebarOpen = $state(true);
  // The right panel «Player screen» (hidden — its status and «show» at the end of the tab bar).
  panelOpen = $state(true);
  settingsOpen = $state(false);
  settingsSection = $state<string>('');
  // Экран, выбранный для игроков (null — подобрать автоматически).
  displayId = $state<number | null>(null);
  mapDisplayId = $state<number | null>(null);
  // Блоки правой панели «Экран игроков», которые мастер свернул (пустые блоки свёрнуты и так).
  screenClosed = $state<string[]>([]);

  constructor() {
    const s = load();
    this.tabs = (s.tabs ?? []).filter((id) => known.has(id));
    this.active = s.active && this.tabs.includes(s.active) ? s.active : (this.tabs[0] ?? null);
    this.sidebar = s.sidebar && known.has(s.sidebar) ? s.sidebar : null;
    this.sidebarOpen = s.sidebarOpen ?? true;
    this.panelOpen = s.panelOpen ?? true;
    this.displayId = s.displayId ?? null;
    this.mapDisplayId = s.mapDisplayId ?? null;
    this.screenClosed = (s.screenClosed ?? []).map(moduleId);

    // При первом запуске открываем первый модуль.
    const first = controlContributions[0];
    if (!this.tabs.length && !this.sidebar && first) this.select(first.id);
  }

  // Выбранный экран, если он подключён; иначе неосновной (проектор / телевизор), иначе любой.
  get display() {
    const list = store.displays;
    return list.find((d) => d.id === (store.displayTargets?.scene ?? this.displayId)) ?? list.find((d) => !d.primary) ?? list[0] ?? null;
  }

  get mapDisplay() {
    const id = store.displayTargets ? store.displayTargets.maps : this.mapDisplayId;
    return store.displays.find((d) => d.id === id && d.id !== this.display?.id) ?? null;
  }

  assignMonitor(role: 'scene' | 'maps', id: number | null) {
    const current = this.display;
    if (!current) return;
    let scene = current.id;
    let maps = this.mapDisplay?.id ?? null;
    if (role === 'scene' && id !== null) {
      if (id === maps) maps = scene;
      scene = id;
    } else {
      maps = id;
      if (maps === scene) {
        const others = store.displays.filter((d) => d.id !== maps);
        const replacement = this.mapDisplay ?? others.find((d) => !d.primary) ?? others[0];
        if (!replacement) return;
        scene = replacement.id;
      }
    }
    this.displayId = scene;
    this.mapDisplayId = maps;
    if (store.displayOpen) return window.api.openDisplay(scene, maps ?? undefined);
  }

  toggleDisplay() {
    if (store.displayOpen) return window.api.closeDisplay();
    if (this.display) return window.api.openDisplay(this.display.id, this.mapDisplay?.id);
  }

  // Клик по модулю в полосе слева: показать его панель и вкладку. Повторный клик сворачивает панель.
  select(id: ModuleId) {
    // У модуля нет боковой панели: просто открываем его вкладку, панель оставляем как есть.
    if (!controlContributions.find((c) => c.id === id)?.sidebar) {
      this.openTab(id);
      return;
    }
    if (this.sidebar === id && this.sidebarOpen && this.active === id) {
      this.sidebarOpen = false;
      return;
    }
    this.sidebar = id;
    this.sidebarOpen = true;
    this.openTab(id);
  }

  openTab(id: ModuleId) {
    const c = controlContributions.find((x) => x.id === id);
    if (!c?.view) return;
    if (!this.tabs.includes(id)) this.tabs = [...this.tabs, id];
    this.active = id;
  }

  closeTab(id: ModuleId) {
    const i = this.tabs.indexOf(id);
    if (i < 0) return;
    this.tabs = this.tabs.filter((t) => t !== id);
    if (this.active === id) this.active = this.tabs[Math.min(i, this.tabs.length - 1)] ?? null;
  }

  // A part was hidden: its tab and side panel go (a link from another part can still open its tab).
  hide(id: ModuleId) {
    this.closeTab(id);
    if (this.sidebar === id) this.sidebar = null;
  }

  openSettings(section = '') {
    this.settingsSection = section;
    this.settingsOpen = true;
  }

  save() {
    const s: Saved = {
      tabs: this.tabs,
      active: this.active,
      sidebar: this.sidebar,
      sidebarOpen: this.sidebarOpen,
      panelOpen: this.panelOpen,
      displayId: this.displayId,
      mapDisplayId: this.mapDisplayId,
      screenClosed: this.screenClosed,
    };
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* не страшно: просто не запомним раскладку */
    }
  }
}

export const workspace = new Workspace();
provideNav({
  openTab: (id) => workspace.openTab(id),
  mapDisplay: () => workspace.mapDisplay ?? workspace.display,
  openSettings: (section) => {
    workspace.settingsSection = section;
    workspace.settingsOpen = true;
  },
  closeSettings: () => (workspace.settingsOpen = false),
});

$effect.root(() => {
  $effect(() => workspace.save());
});
