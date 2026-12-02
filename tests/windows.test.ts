import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';

const allDisplays = [0, 1, 2].map((id) => ({ id, bounds: { x: 1000 * id, y: 0, width: 1000, height: 800 } }));
let displays = allDisplays;
const screen = Object.assign(new EventEmitter(), { getAllDisplays: () => displays });
const windows: PlayerWindow[] = [];

class PlayerWindow extends EventEmitter {
  webContents = { send: vi.fn() };
  loadFile = vi.fn();
  isDestroyed = () => false;
  close = vi.fn(() => this.emit('closed'));

  constructor(readonly options: { x: number }) {
    super();
    windows.push(this);
  }
}

vi.mock('electron', () => ({ app: { isPackaged: true }, BrowserWindow: PlayerWindow, screen }));
const { openDisplay, closeDisplay, getDisplayTargets, watchDisplays } = await import('../src/main/windows');

afterEach(() => {
  closeDisplay();
  windows.length = 0;
  screen.removeAllListeners();
  displays = allDisplays;
});

it('opens one combined player display with only two connected displays', () => {
  displays = allDisplays.slice(0, 2);
  openDisplay(1);
  openDisplay(1, 0, 'maps');
  expect(getDisplayTargets()).toEqual({ main: 1, additional: null, content: null });
  expect(windows).toHaveLength(1);
  expect(windows[0]!.loadFile).toHaveBeenCalledWith(expect.any(String), { query: { id: '1' } });
});

it('switches both windows from maps to handouts during play', () => {
  openDisplay(2, 0, 'maps');
  expect(windows.map((w) => w.options.x)).toEqual([2000, 0]);
  expect(windows.map((w) => w.loadFile.mock.calls[0]?.[1].query.id)).toEqual(['2', '0']);
  openDisplay(2, 0, 'handouts');
  expect(windows).toHaveLength(2);
  const targets = { main: 2, additional: 0, content: 'handouts' };
  expect(getDisplayTargets()).toEqual(targets);
  for (const w of windows) {
    expect(w.loadFile).toHaveBeenCalledOnce();
    expect(w.close).not.toHaveBeenCalled();
    expect(w.webContents.send).toHaveBeenLastCalledWith('display:status', targets);
  }
});

it('keeps the main window open with its current content when the additional display disconnects', () => {
  watchDisplays();
  openDisplay(1, 2, 'maps');
  openDisplay(1, 1, 'handouts');
  openDisplay(1, 99, 'handouts');
  expect(getDisplayTargets()).toEqual({ main: 1, additional: 2, content: 'maps' });

  displays = allDisplays.slice(0, 2);
  screen.emit('display-removed', {}, allDisplays[2]);
  expect(getDisplayTargets()).toEqual({ main: 1, additional: null, content: 'maps' });
  expect(windows[1]!.close).toHaveBeenCalledOnce();
  expect(windows[0]!.close).not.toHaveBeenCalled();

  openDisplay(1);
  expect(getDisplayTargets()).toEqual({ main: 1, additional: null, content: null });
  expect(windows).toHaveLength(2);
  expect(windows[0]!.close).not.toHaveBeenCalled();
});

it('closes both windows when the main window closes', () => {
  openDisplay(1, 2, 'handouts');
  windows[0]!.close();
  expect(getDisplayTargets()).toBeNull();
  expect(windows[1]!.close).toHaveBeenCalledOnce();
});
