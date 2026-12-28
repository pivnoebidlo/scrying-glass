import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import type { BrowserWindow } from 'electron';
import { LssSheetWindows } from '../src/main/lssSheetWindow';
import type { RoomView } from '../src/shared/lssRoom';

const windows: TestWindow[] = [];
class TestWindow extends EventEmitter {
  webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler: vi.fn(), getOSProcessId: () => 1 });
  loadURL = vi.fn(async (_url: string) => {});
  visible: boolean;
  destroyed = false;
  constructor(readonly options: Electron.BrowserWindowConstructorOptions) {
    super();
    this.visible = options.show !== false;
    windows.push(this);
  }
  isVisible() { return this.visible; }
  isMinimized() { return false; }
  isDestroyed() { return this.destroyed; }
  hide() { this.visible = false; this.emit('hide'); }
  show() { this.visible = true; this.emit('show'); }
  destroy() { this.destroyed = true; this.emit('closed'); }
  close() { this.destroy(); }
}
vi.mock('electron', () => ({
  get BrowserWindow() { return TestWindow; },
  app: { getAppMetrics: () => [1, 2].map(pid => ({ pid, memory: { workingSetSize: 2048 } })) },
}));
vi.mock('../src/main/accounts', () => ({ sessionOf: (id: string) => id }));
const a = 'a'.repeat(24), b = 'b'.repeat(24), c = 'c'.repeat(24);
const room: RoomView = { adventure: 'Game', code: 'room', status: 'live', write: true,
  members: [a,b,c].map(id => ({ id, name: 'Hero', freshness: 'current' })) };
const owner = Object.assign(new EventEmitter(), { isDestroyed: () => false }) as BrowserWindow;
const sheets = new LssSheetWindows(vi.fn());
const sync = (ids: string[], view = room, auto = true) => sheets.sync(view, owner, new Set(ids), auto);
const status = (id: string) => sheets.status.find(p => p.id === id);
afterEach(() => {
  sheets.stop();
  sheets.signedIn();
  windows.length = 0;
  vi.useRealTimers();
});

it('bounds concurrent loads, deduplicates members and keeps the pages isolated', async () => {
  sync([a,b,a,c,'other']);
  expect(windows).toHaveLength(2);
  expect(status(c)?.phase).toBe('queued');
  await Promise.resolve();
  expect(windows).toHaveLength(3);
  const first = windows[0]!;
  expect(first.options.webPreferences).toMatchObject({ sandbox: true, session: 'lss', nodeIntegration: false,
    contextIsolation: true, backgroundThrottling: false });
  expect(first.options.webPreferences?.preload).toBeUndefined();
  expect(first.loadURL).toHaveBeenCalledWith('https://longstoryshort.app/characters/digital/' + a + '/');
  const preventDefault = vi.fn();
  first.webContents.emit('will-navigate', { url: 'https://longstoryshort.app.fake.test/', preventDefault });
  expect(preventDefault).toHaveBeenCalledOnce();
  expect(windows.every(w => !w.visible)).toBe(true);
  expect(sheets.memoryMiB()).toBe(2);
  expect(owner.listenerCount('closed')).toBe(1);
  sync([a,b,c], { ...room, members: room.members.map(m => ({...m, damage: m.id === a})) });
  expect(status(a)?.phase).toBe('loaded');
  expect(status(b)?.phase).toBe('starting');
  expect(sheets.act(owner, room, a, 'open')).toBe(true);
  expect(status(a)?.hidden).toBe(false);
  expect(status(b)?.hidden).toBe(true);
  sheets.act(owner, room, a, 'hide');
  expect(status(a)?.hidden).toBe(true);
  expect(first.loadURL).toHaveBeenCalledOnce();
  owner.emit('closed');
  expect(windows.every(w => w.destroyed)).toBe(true);
  expect(sheets.status).toEqual([]);
});

it('closes, pauses and resumes one hero without disturbing the rest', () => {
  sync([a,b]);
  sheets.act(owner,room,a,'close');
  sync([a,b]);
  expect(status(a)).toBeUndefined();
  expect(status(b)).toBeDefined();
  sync([b]);
  sync([a,b]);
  expect(status(a)?.hidden).toBe(true);
  sync([a,b],{ ...room, members: room.members.slice(1) });
  expect(status(a)).toBeUndefined();
  expect(windows[1]?.destroyed).toBe(false);
  expect(windows[1]?.loadURL).toHaveBeenCalledOnce();
});

it('keeps pages on reconnect, cleans up on room changes and respects manual and read-only modes', () => {
  sync([a,b], { ...room, write: false });
  expect(sheets.act(owner,room,a,'open')).toBe(false);
  sync([a,b],room,false);
  expect(windows).toHaveLength(0);
  expect(sheets.act(owner,room,'d'.repeat(24),'open')).toBe(false);
  expect(sheets.act(owner,room,a,'open')).toBe(true);
  sync([a,b]);
  sync([a,b], { ...room, status:'retry', members:[] });
  sync([a,b], { ...room, status:'connecting', members:[] });
  sync([a,b]);
  expect(windows).toHaveLength(2);
  sync([a,b],room,false);
  expect(windows[0]?.destroyed).toBe(false);
  expect(windows[1]?.destroyed).toBe(true);
  sync([a,b],{...room, adventure:'Other'},false);
  expect(windows[0]?.destroyed).toBe(true);
  sync([a,b]);
  sheets.signOut();
  sync([a,b]);
  expect(sheets.status).toEqual([]);
  sheets.signedIn();
  sync([a,b]);
  sync([a,b],{...room, write:false});
  expect(sheets.status).toEqual([]);
  expect(owner.listenerCount('closed')).toBe(0);
});

it('retries only a failed renderer, never reloads during a command, and cancels retries on stop', async () => {
  vi.useFakeTimers();
  sync([a,b]);
  await Promise.resolve();
  const first = windows[0]!;
  first.webContents.emit('render-process-gone');
  expect(status(a)?.phase).toBe('retry');
  sync([a,b],{...room,pending:[a]});
  await vi.advanceTimersByTimeAsync(2000);
  expect(first.loadURL).toHaveBeenCalledOnce();
  sync([a,b]);
  await Promise.resolve();
  expect(first.loadURL).toHaveBeenCalledTimes(2);
  expect(windows[1]?.loadURL).toHaveBeenCalledOnce();
  first.webContents.emit('render-process-gone');
  sheets.stop();
  await vi.advanceTimersByTimeAsync(60000);
  expect(first.loadURL).toHaveBeenCalledTimes(2);
  expect(sheets.status).toEqual([]);
});

it('bounds retries for a crashing sheet and recovers after reconnect without touching healthy pages', async () => {
  vi.useFakeTimers();
  sync([a,b]);
  await Promise.resolve();
  const first = windows[0]!;
  for (const delay of [2000,6000,18000]) {
    first.webContents.emit('render-process-gone');
    await vi.advanceTimersByTimeAsync(delay);
  }
  first.webContents.emit('render-process-gone');
  await vi.advanceTimersByTimeAsync(60000);
  expect(first.loadURL).toHaveBeenCalledTimes(4);
  expect(status(a)?.phase).toBe('failed');
  expect(status(b)?.phase).toBe('loaded');
  sync([a,b],{ ...room, status:'retry', members:[] });
  sync([a,b]);
  await vi.advanceTimersByTimeAsync(12000);
  expect(status(a)?.phase).toBe('loaded');
  expect(windows[1]?.loadURL).toHaveBeenCalledOnce();
});

it('cancels a queued sheet and ignores late completions from a previous adventure', async () => {
  sync([a,b,c]);
  sheets.act(owner,room,c,'close');
  sync([a,b,c]);
  expect(windows).toHaveLength(2);
  sync([a],{ ...room, adventure:'Other' });
  await Promise.resolve();
  expect(sheets.status).toEqual([{id:a, hidden:true, phase:'starting'}]);
  expect(windows.slice(0,2).every(w => w.destroyed)).toBe(true);
  expect(windows).toHaveLength(3);
});

it('does not reload an editable sheet when another character needs sign-in', async () => {
  sync([a,b],{ ...room, members: room.members.map(m => ({...m, heal:m.id === a})) });
  await Promise.resolve();
  sheets.signedIn();
  expect(windows[0]?.loadURL).toHaveBeenCalledOnce();
  expect(windows[1]?.loadURL).toHaveBeenCalledTimes(2);
});
