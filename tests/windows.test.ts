import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';

const monitors = [0, 1, 2].map((id) => ({ id, bounds: { x: 1000 * id, y: 0, width: 1000, height: 800 } }));
const screen = Object.assign(new EventEmitter(), { getAllDisplays: () => monitors });
const windows: PlayerWindow[] = [];

class PlayerWindow extends EventEmitter {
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
});

it('opens a combined player window by default', () => {
  openDisplay(1);
  expect(getDisplayTargets()).toEqual({ scene: 1, maps: null });
  expect(windows).toHaveLength(1);
  expect(windows[0]!.loadFile).toHaveBeenCalledWith(expect.any(String), { query: { role: 'combined' } });
});

it('opens distinct roles on the selected monitors and closes the pair together', () => {
  openDisplay(2, 0);
  expect(getDisplayTargets()).toEqual({ scene: 2, maps: 0 });
  expect(windows.map((w) => w.options.x)).toEqual([2000, 0]);
  expect(windows.map((w) => w.loadFile.mock.calls[0]?.[1].query.role)).toEqual(['scene', 'maps']);
  windows[1]!.close();
  expect(windows[0]!.close).toHaveBeenCalledOnce();
  expect(getDisplayTargets()).toBeNull();
});

it('ignores conflicting or stale assignments and stops when an active monitor disconnects', () => {
  watchDisplays();
  openDisplay(1, 2);
  openDisplay(1, 1);
  openDisplay(1, 99);
  screen.emit('display-removed', {}, monitors[0]);
  expect(windows).toHaveLength(2);
  expect(getDisplayTargets()).toEqual({ scene: 1, maps: 2 });
  screen.emit('display-removed', {}, monitors[2]);
  expect(getDisplayTargets()).toBeNull();
  for (const w of windows) expect(w.close).toHaveBeenCalledOnce();
});
