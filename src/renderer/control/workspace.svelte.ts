// Раскладка окна управления: открытые вкладки, боковая панель, настройки. Живёт только в окне,
// в ядро не попадает. Вкладки и боковая панель запоминаются между запусками.
import type { AdditionalDisplayContent } from '../../shared/api';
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
  additionalDisplayId: number | null;
  additionalContent: AdditionalDisplayContent;
  mapDisplayId?: number;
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
  additionalDisplayId = $state<number | null>(null);
  additionalContent = $state<AdditionalDisplayContent>('maps');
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
    this.additionalDisplayId = s.additionalDisplayId ?? s.mapDisplayId ?? null;
    this.additionalContent = s.additionalContent === 'handouts' ? 'handouts' : 'maps';
    this.screenClosed = (s.screenClosed ?? []).map(moduleId);

    // При первом запуске открываем первый модуль.
    const first = controlContributions[0];
    if (!this.tabs.length && !this.sidebar && first) this.select(first.id);
  }

  // Выбранный экран, если он подключён; иначе неосновной (проектор / телевизор), иначе любой.
  get display() {
    const list = store.displays;
    return list.find((d) => d.id === (store.displayTargets?.main ?? this.displayId)) ?? list.find((d) => !d.primary) ?? list[0] ?? null;
  }

  get additionalDisplay() {
    const id = store.displayTargets ? store.displayTargets.additional
      : store.displays.length >= 3 ? this.additionalDisplayId : null;
    return store.displays.find((d) => d.id === id && d.id !== this.display?.id) ?? null;
  }

  get routedContent() {
    if (store.displayTargets) return store.displayTargets.content;
    return this.additionalDisplay ? this.additionalContent : null;
  }

  assignMainDisplay(id: number) {
    const current = this.display;
    if (!current) return;
    let additional = this.additionalDisplay?.id;
    if (additional === id) {
      additional = current.id;
      this.additionalDisplayId = additional;
    }
    this.displayId = id;
    if (store.displayOpen) return window.api.openDisplay(id, additional, this.routedContent ?? undefined);
  }

  assignAdditionalDisplay(id: number | null) {
    if (id === null) return this.showOnMainDisplay();
    const current = this.display;
    if (!current || store.displays.length < 3) return;
    let main = current.id;
    if (main === id) {
      const others = store.displays.filter((d) => d.id !== id);
      main = this.additionalDisplay?.id ?? (others.find((d) => !d.primary) ?? others[0])!.id;
    }
    this.displayId = main;
    this.additionalDisplayId = id;
    if (store.displayOpen) return window.api.openDisplay(main, id, this.additionalContent);
  }

  assignAdditionalContent(content: AdditionalDisplayContent) {
    this.additionalContent = content;
    if (store.displayOpen && this.display && this.additionalDisplay) {
      return window.api.openDisplay(this.display.id, this.additionalDisplay.id, content);
    }
  }

  showOnMainDisplay() {
    this.additionalDisplayId = null;
    if (store.displayOpen && this.display) return window.api.openDisplay(this.display.id);
  }

  toggleDisplay() {
    if (store.displayOpen) return window.api.closeDisplay();
    if (this.display) {
      return window.api.openDisplay(this.display.id, this.additionalDisplay?.id, this.routedContent ?? undefined);
    }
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
      additionalDisplayId: this.additionalDisplayId,
      additionalContent: this.additionalContent,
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
  mapDisplay: () => (workspace.routedContent === 'maps' ? workspace.additionalDisplay : null) ?? workspace.display,
  openSettings: (section) => {
    workspace.settingsSection = section;
    workspace.settingsOpen = true;
  },
  closeSettings: () => (workspace.settingsOpen = false),
});

$effect.root(() => {
  $effect(() => workspace.save());
});
