import { systemLaunch } from './systemLaunch';
// Окна: управление и экран игроков.
import { t } from '../shared/i18n';
import { app, BrowserWindow, screen, type WebPreferences } from 'electron';
import { appendFileSync } from 'node:fs';
import * as path from 'node:path';
import type { AdditionalDisplayContent, DisplayInfo, DisplayTargets, WindowFrame } from '../shared/api';

let controlWindow: BrowserWindow | null = null;
const playerWindows = new Map<number, BrowserWindow>();
let targets: DisplayTargets | null = null;

export const getControlWindow = () => controlWindow;
export const getDisplayTargets = () => targets;

const webPreferences: WebPreferences = {
  preload: path.join(__dirname, '../preload/index.js'),
  contextIsolation: true,
  nodeIntegration: false,
};

// В разработке страницы отдаёт dev-сервер Vite, в собранном приложении они лежат рядом.
function loadPage(win: BrowserWindow, page: 'control' | 'display', id?: number) {
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (!app.isPackaged && devUrl) return win.loadURL(`${devUrl}/${page}/index.html${id === undefined ? '' : `?id=${id}`}`);
  return win.loadFile(path.join(__dirname, `../renderer/${page}/index.html`), { query: id === undefined ? {} : { id: String(id) } });
}

// Track only the initial mount. Never reload an active editor or a player display.
function startControl(win: BrowserWindow) {
  const page = win.webContents;
  const started = Date.now();
  const events: string[] = [];
  let timer: ReturnType<typeof setTimeout>;
  function trace(event: string) {
    events.push(`${Date.now() - started}ms ${event}`);
  }
  function record(event: string) {
    trace(event);
    try {
      appendFileSync(path.join(app.getPath('userData'), 'control-startup.log'),
        new Date(started).toISOString() + ' ' + events.join(', ') + '\n');
    } catch { /* Logging must not block startup. */ }
  }
  const dom = () => trace('dom-ready');
  const gone = (_: Electron.Event, info: Electron.RenderProcessGoneDetails) => trace(info.reason);
  const preload = () => trace('preload-error');
  function stop() {
    clearTimeout(timer);
    page.off('dom-ready', dom);
    page.off('render-process-gone', gone);
    page.off('preload-error', preload);
  }
  function attempt() {
    void loadPage(win, 'control').then(() => trace('loaded'), () => trace('load-failed'));
  }
  page.on('dom-ready', dom);
  page.on('render-process-gone', gone);
  page.on('preload-error', preload);
  page.once('destroyed', stop);
  page.ipc.once('control:ready', () => {
    stop();
    systemLaunch()?.ready?.();
    if (app.isPackaged) record('mounted');
  });
  if (app.isPackaged) {
    timer = setTimeout(() => {
      if (win.isDestroyed()) return;
      record('retry');
      attempt();
    }, 20000);
  }
  attempt();
}

function notifyDisplayStatus() {
  for (const win of [controlWindow, ...playerWindows.values()]) {
    if (win && !win.isDestroyed()) win.webContents.send('display:status', targets);
  }
}

// The height of the title row: the tab bar (Tabs.svelte) is the window's title bar.
export const TITLE_HEIGHT = 38;

// frame: 'system' — the system title bar; 'mac' — none, the traffic lights inside the window, in the title row;
// 'overlay' (Windows, Linux) — none, the system buttons drawn over the top right corner in the theme's colours.
// The page learns it from --sg-frame (preload: window.api.frame) before it draws anything.
export function createControlWindow(frame: WindowFrame, overlay: { color: string; symbolColor: string }, bounds?: Electron.Rectangle) {
  controlWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    ...bounds,
    minWidth: 900,
    minHeight: 560,
    title: 'Scrying Glass',
    backgroundColor: '#1e1e1e',
    ...(frame === 'mac' ? { titleBarStyle: 'hidden' as const, trafficLightPosition: { x: 15, y: 13 } } : {}),
    ...(frame === 'overlay' ? { titleBarStyle: 'hidden' as const, titleBarOverlay: { ...overlay, height: TITLE_HEIGHT } } : {}),
    // Здесь играет музыка: окно не должно притормаживать, даже если его свернули.
    webPreferences: { ...webPreferences, backgroundThrottling: false, additionalArguments: [`--sg-frame=${frame}`, ...(app.getName() === 'Scrying Glass Lab' ? ['--sg-lab'] : [])] },
  });
  startControl(controlWindow);
  // Full screen on macOS hides the traffic lights: the page drops the room it keeps for them.
  const fullscreen = (on: boolean) => () => controlWindow?.webContents.send('window:fullscreen', on);
  controlWindow.on('enter-full-screen', fullscreen(true));
  controlWindow.on('leave-full-screen', fullscreen(false));
  controlWindow.on('closed', () => {
    controlWindow = null;
    closeDisplay();
  });
}

// The title bar is set when a window is created: a new control window in the old one's place (same size, maximized
// or not); the old one goes without its «closed» handler — the player screen and the app stay.
export function recreateControlWindow(frame: WindowFrame, overlay: { color: string; symbolColor: string }) {
  const old = controlWindow;
  if (!old || old.isDestroyed()) return createControlWindow(frame, overlay);
  const maximized = old.isMaximized();
  const bounds = old.getNormalBounds();
  old.removeAllListeners('closed');
  createControlWindow(frame, overlay, bounds);
  if (maximized) controlWindow?.maximize();
  old.destroy();
}

export function listDisplays(): DisplayInfo[] {
  const primaryId = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d) => ({
    id: d.id,
    primary: d.id === primaryId,
    width: d.size.width,
    height: d.size.height,
    label: d.label,
  }));
}

function closePlayerWindow(id: number) {
  const win = playerWindows.get(id);
  playerWindows.delete(id);
  if (win && !win.isDestroyed()) win.close();
}

export function closeDisplay() {
  targets = null;
  for (const id of playerWindows.keys()) closePlayerWindow(id);
  notifyDisplayStatus();
}

function detachAdditionalDisplay() {
  if (!targets || targets.additional === null) return;
  const id = targets.additional;
  targets = { ...targets, additional: null };
  closePlayerWindow(id);
  notifyDisplayStatus();
}

export function openDisplay(id: number, additionalId?: number, content?: AdditionalDisplayContent) {
  const displays = screen.getAllDisplays();
  const main = displays.find((d) => d.id === id);
  const additional = displays.find((d) => d.id === additionalId);
  if (!main || (additionalId !== undefined && (!additional || displays.length < 3 || id === additionalId || !content))) return;
  if (content !== undefined && content !== 'maps' && content !== 'handouts') return;

  // Keep windows on displays that are still in use, including when their content changes.
  const next = additional ? [main, additional] : [main];
  const opened: number[] = [];
  try {
    for (const display of next) {
      if (playerWindows.has(display.id)) continue;
      createPlayerWindow(display);
      opened.push(display.id);
    }
  } catch (error) {
    for (const id of opened) closePlayerWindow(id);
    throw error;
  }
  targets = { main: id, additional: additional?.id ?? null, content: content ?? null };
  for (const id of playerWindows.keys()) {
    if (id !== targets.main && id !== targets.additional) closePlayerWindow(id);
  }
  notifyDisplayStatus();
}

function createPlayerWindow(target: Electron.Display) {
  // Если выбран тот же экран, где окно управления, открываем обычное окно-превью.
  const controlDisplay = controlWindow ? screen.getDisplayMatching(controlWindow.getBounds()) : null;
  const fullscreen = !(controlDisplay && controlDisplay.id === target.id);

  const b = target.bounds;
  // Экран игроков рисует всегда, даже если окно чем-то перекрыто: переходы и анимации не должны тормозить.
  const displayPrefs = { ...webPreferences, backgroundThrottling: false };
  const win = new BrowserWindow(
    fullscreen
      ? { x: b.x, y: b.y, width: b.width, height: b.height, frame: false, show: false, backgroundColor: '#000000', webPreferences: displayPrefs }
      : { x: b.x + 100, y: b.y + 100, width: 960, height: 540, title: t('core.preview'), show: false, backgroundColor: '#000000', webPreferences: displayPrefs }
  );
  playerWindows.set(target.id, win);
  win.once('ready-to-show', () => {
    if (playerWindows.get(target.id) !== win) return;
    win.show();
    if (fullscreen) {
      if (process.platform === 'darwin') win.setSimpleFullScreen(true);
      else win.setFullScreen(true);
    }
  });
  win.on('closed', () => {
    if (playerWindows.get(target.id) !== win) return;
    playerWindows.delete(target.id);
    if (targets?.main === target.id) closeDisplay();
    else if (targets?.additional === target.id) detachAdditionalDisplay();
  });
  loadPage(win, 'display', target.id);
}

export function watchDisplays() {
  const refresh = () => {
    if (controlWindow && !controlWindow.isDestroyed()) controlWindow.webContents.send('displays:changed');
  };
  screen.on('display-added', refresh);
  screen.on('display-metrics-changed', refresh);
  screen.on('display-removed', (_event, display) => {
    if (targets?.main === display.id) closeDisplay();
    else if (targets?.additional === display.id || screen.getAllDisplays().length < 3) detachAdditionalDisplay();
    refresh();
  });
}
