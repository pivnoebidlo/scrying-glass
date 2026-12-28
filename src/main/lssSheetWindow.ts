import { app, BrowserWindow } from 'electron';
import { sessionOf } from './accounts';
import type { RoomView, SheetWindowAction, SheetWindowStatus } from '../shared/lssRoom';

const site = 'https://longstoryshort.app';
const allowed = (url: string) => {
  const page = URL.parse(url);
  return page?.origin === site && page.protocol === 'https:' && !page.username && !page.password;
};

type Timer = ReturnType<typeof setTimeout>;
interface Sheet {
  id: string;
  automatic: boolean;
  linked: boolean;
  win?: BrowserWindow;
  phase: SheetWindowStatus['phase'];
  timer?: Timer;
  attempt: number;
  loadedAt?: number;
  generation: number;
}

const parallelLoads = 2;
const retryDelays = [2000, 6000, 18000];

// One isolated page per character, one browser session and one API stream for the room.
// Page state never grants permission to edit or causes a game command to be replayed.
export class LssSheetWindows {
  private sheets = new Map<string, Sheet>();
  private dismissed = new Set<string>();
  private signedOut = false;
  private owner?: BrowserWindow;
  private room?: RoomView;
  private linked = new Set<string>();
  private notifying = false;

  constructor(private changed: () => void) {}

  private notify() {
    if (this.notifying) return;
    this.notifying = true;
    queueMicrotask(() => { this.notifying = false; this.changed(); });
  }

  owns(win: BrowserWindow) {
    for (const sheet of this.sheets.values()) if (sheet.win === win) return true;
    return false;
  }

  get status(): SheetWindowStatus[] {
    return Array.from(this.sheets.values(), ({ id, win, phase }) => ({
      id, phase, hidden: !win || win.isDestroyed() || !win.isVisible() || win.isMinimized(),
    }));
  }

  // Count shared renderer processes once. No sampling loop while the panel is closed.
  memoryMiB() {
    const pids = new Set<number>();
    for (const { win } of this.sheets.values()) {
      if (win && !win.isDestroyed()) pids.add(win.webContents.getOSProcessId());
    }
    const kib = app.getAppMetrics().reduce((sum, m) => sum + (pids.has(m.pid) ? m.memory.workingSetSize : 0), 0);
    return Math.round(kib / 1024);
  }

  sync(room: RoomView, owner: BrowserWindow | null, linked: ReadonlySet<string>, automatic: boolean) {
    const old = this.room;
    if (!room.write || !room.code || !room.adventure || !owner || owner.isDestroyed() ||
        !['live', 'retry', 'connecting'].includes(room.status)) {
      this.stop();
      return;
    }
    if (old?.code !== room.code || old.adventure !== room.adventure || owner !== this.owner) {
      this.stop();
      this.owner = owner;
      owner.once('closed', this.stop);
    }
    this.room = room;
    this.linked = new Set(linked);
    const members = new Map(room.members.map(m => [m.id, m]));
    for (const id of this.dismissed) if (!linked.has(id)) this.dismissed.delete(id);
    for (const sheet of this.sheets.values()) {
      const m = members.get(sheet.id);
      if ((sheet.automatic && !automatic) || (sheet.linked && !linked.has(sheet.id)) || (!m && room.status === 'live')) {
        this.remove(sheet);
        continue;
      }
      sheet.linked = linked.has(sheet.id);
      if (room.status !== 'live') continue;
      if (sheet.phase === 'starting' && m?.freshness === 'current' && (m.damage || m.heal)) {
        this.ready(sheet);
      } else if (old?.status !== 'live' && (sheet.phase === 'failed' || sheet.phase === 'retry')) {
        this.enqueue(sheet);
      }
    }
    if (room.status !== 'live') return;
    if (automatic && !this.signedOut) {
      for (const id of linked) {
        if (members.has(id) && !this.dismissed.has(id) && !this.sheets.has(id) && /^[a-f0-9]{24}$/i.test(id))
          this.add(id, true);
      }
    }
    this.pump();
  }

  private add(id: string, automatic: boolean) {
    const sheet: Sheet = { id, automatic, linked: this.linked.has(id), phase: 'queued', attempt: 0, generation: 0 };
    this.sheets.set(id, sheet);
    this.notify();
    return sheet;
  }

  private remove(sheet: Sheet) {
    this.sheets.delete(sheet.id);
    clearTimeout(sheet.timer);
    if (sheet.win && !sheet.win.isDestroyed()) sheet.win.destroy();
    this.notify();
  }

  stop = () => {
    this.owner?.off('closed', this.stop);
    this.owner = undefined;
    this.room = undefined;
    this.dismissed.clear();
    this.linked.clear();
    for (const sheet of this.sheets.values()) this.remove(sheet);
  };

  setAutomatic(enabled: boolean) {
    if (enabled) this.dismissed.clear();
  }

  signOut() {
    this.signedOut = true;
    this.stop();
  }

  signedIn() {
    this.signedOut = false;
    for (const sheet of this.sheets.values()) {
      const member = this.room?.members.find(m => m.id === sheet.id);
      if (sheet.win && !sheet.win.isVisible() && !this.room?.pending?.includes(sheet.id) &&
          !member?.damage && !member?.heal && sheet.phase !== 'loading') this.enqueue(sheet);
    }
    this.pump();
  }

  act(owner: BrowserWindow, room: RoomView, id: string, action: SheetWindowAction): boolean {
    if (owner !== this.owner || !room.write || room.code !== this.room?.code || room.adventure !== this.room?.adventure ||
        typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) return false;
    let sheet = this.sheets.get(id);
    if (!sheet) {
      if (action !== 'open' || room.status !== 'live' || !room.members.some(m => m.id === id)) return false;
      this.dismissed.delete(id);
      sheet = this.add(id, false);
    }
    const win = sheet.win;
    if (action === 'close') {
      if (win) win.close();
      else { this.dismissed.add(id); this.remove(sheet); }
      return true;
    }
    if (action === 'hide' && win) { win.hide(); return true; }
    if (action === 'reload') {
      if (room.pending?.includes(id)) return false;
      this.enqueue(sheet);
      this.pump();
      return true;
    }
    if (action !== 'open' && action !== 'show') return false;
    if (!win) this.load(sheet, true);
    else {
      if (win.isMinimized()) win.restore();
      win.show();
    }
    return true;
  }

  private create(sheet: Sheet, visible: boolean) {
    const win = new BrowserWindow({
      show: visible, width: 1080, height: 800, title: 'Long Story Short', autoHideMenuBar: true,
      webPreferences: {
        session: sessionOf('lss'), sandbox: true, contextIsolation: true, nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    sheet.win = win;
    const contents = win.webContents;
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', e => { if (!allowed(e.url)) e.preventDefault(); });
    contents.on('will-redirect', e => { if (e.isMainFrame && !allowed(e.url)) e.preventDefault(); });
    contents.on('render-process-gone', () => this.failed(sheet, sheet.generation));
    const changed = () => this.notify();
    win.on('hide', changed).on('show', changed).on('minimize', changed).on('restore', changed);
    win.once('closed', () => {
      if (this.sheets.get(sheet.id) !== sheet) return;
      this.dismissed.add(sheet.id);
      sheet.win = undefined;
      this.remove(sheet);
      this.pump();
    });
    return win;
  }

  private enqueue(sheet: Sheet) {
    clearTimeout(sheet.timer);
    sheet.generation++;
    sheet.phase = 'queued';
    sheet.attempt = 0;
    this.notify();
  }

  private pump() {
    if (this.room?.status !== 'live') return;
    let free = parallelLoads;
    for (const sheet of this.sheets.values()) if (sheet.phase === 'loading') free--;
    for (const sheet of this.sheets.values()) {
      if (free <= 0) break;
      if (sheet.phase !== 'queued' || this.room.pending?.includes(sheet.id)) continue;
      free--;
      this.load(sheet, false);
    }
  }

  private ready(sheet: Sheet) {
    clearTimeout(sheet.timer);
    sheet.phase = 'loaded';
    this.notify();
  }

  private failed(sheet: Sheet, generation: number) {
    if (this.sheets.get(sheet.id) !== sheet || sheet.generation !== generation ||
        sheet.phase === 'retry' || sheet.phase === 'failed') return;
    clearTimeout(sheet.timer);
    if (sheet.loadedAt && Date.now() - sheet.loadedAt > 60000) sheet.attempt = 0;
    sheet.loadedAt = undefined;
    const delay = retryDelays[sheet.attempt++];
    sheet.phase = delay ? 'retry' : 'failed';
    if (delay) sheet.timer = setTimeout(() => {
      sheet.phase = 'queued';
      this.notify();
      this.pump();
    }, delay);
    this.notify();
    this.pump();
  }

  private load(sheet: Sheet, visible: boolean) {
    clearTimeout(sheet.timer);
    const generation = ++sheet.generation;
    sheet.phase = 'loading';
    this.notify();
    const fail = () => this.failed(sheet, generation);
    sheet.timer = setTimeout(fail, 30000);
    try {
      const win = sheet.win ?? this.create(sheet, visible);
      void win.loadURL(site + '/characters/digital/' + sheet.id + '/').then(() => {
        if (this.sheets.get(sheet.id) !== sheet || sheet.generation !== generation || sheet.phase !== 'loading') return;
        clearTimeout(sheet.timer);
        sheet.loadedAt = Date.now();
        const m = this.room?.members.find(m => m.id === sheet.id);
        if (m?.freshness === 'current' && (m.damage || m.heal)) this.ready(sheet);
        else {
          sheet.phase = 'starting';
          sheet.timer = setTimeout(() => this.ready(sheet), 12000);
          this.notify();
        }
        this.pump();
      }, fail);
    } catch { queueMicrotask(fail); }
  }
}
