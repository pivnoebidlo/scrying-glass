// Pure game logic for tile puzzles (mosaic, path, switches) shared between the main process, the control window
// and the player page. No browser-only APIs, no Svelte: safe to import from anywhere.
import { NOTE_SHAPES } from './notes';
import { newSketch, type Sketch, type SketchItem } from './sketch';

// The signs: a shape with its own colour — told apart by either.
export const SIGNS = ['circle', 'ring', 'square', 'frame', 'cross', 'diamond'] as const;
export type Sign = number;
export const SIGN_COLOR = ['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#1b1b1b', '#ef6c00'];
// The signs as text (the journal).
export const SIGN_GLYPH = ['●', '◯', '■', '□', '✕', '◆'];

export type MosaicKind = 'mosaic' | 'path' | 'switches';

export interface MosaicGrid {
  kind: MosaicKind;
  w: number;
  h: number;
  // Sign per cell, row by row; -1 — a hole (mosaic). Switches: 1 — light, 0 — dark.
  cells: number[];
  // Mosaic: the loose tiles; the full picture.
  loose?: Sign[];
  solution?: number[];
  // Path: the order of signs (repeats), the cells of the way from the near (bottom) row to the far (top) one.
  sequence?: Sign[];
  path?: number[];
  // Switches: the slabs to press.
  presses?: number[];
}

// --- At the table: what the players did --------------------------------------------------------------------------

// Switches — the slabs as they are now; mosaic — the tiles put into holes (cell → sign); path — the tiles stepped on.
export interface Play {
  cells?: number[];
  placed?: Record<number, Sign>;
  steps?: number[];
}

// Neighbours in the grid (up, down, left, right — within bounds).
export const near = (i: number, w: number, h: number): number[] => {
  const r = Math.floor(i / w);
  const c = i % w;
  return ([
    [r - 1, c],
    [r + 1, c],
    [r, c - 1],
    [r, c + 1],
  ] as [number, number][])
    .filter(([rr, cc]) => rr >= 0 && rr < h && cc >= 0 && cc < w)
    .map(([rr, cc]) => rr * w + cc);
};

/** A slab pressed: it and its neighbours toggle. */
export function press(cells: number[], n: number, i: number): number[] {
  const out = [...cells];
  for (const j of [i, ...near(i, n, n)]) out[j] = 1 - out[j]!;
  return out;
}

/** A hole clicked: the next of the fallen signs, after the last — empty again. */
export function placeNext(g: MosaicGrid, placed: Record<number, Sign>, i: number): Record<number, Sign> {
  if (g.cells[i] !== -1 || !g.loose) return placed;
  const options = [...new Set(g.loose)].sort((a, b) => a - b);
  const now = placed[i];
  const k = now === undefined ? 0 : options.indexOf(now) + 1;
  const out = { ...placed };
  if (k < options.length) out[i] = options[k]!;
  else delete out[i];
  return out;
}

export function mosaicStatus(g: MosaicGrid, placed: Record<number, Sign>): 'partial' | 'wrong' | 'solved' {
  const holes = g.cells.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0);
  if (holes.some((i) => placed[i] === undefined)) return 'partial';
  return holes.every((i) => placed[i] === g.solution![i]) ? 'solved' : 'wrong';
}

/** A tile clicked on the path: a step from the last one (the first — in the near row); the last one again — back. */
export function stepOn(g: MosaicGrid, steps: number[], i: number): number[] {
  if (steps.at(-1) === i) return steps.slice(0, -1);
  if (steps.includes(i)) return steps;
  if (!steps.length) return i >= (g.h - 1) * g.w ? [i] : steps;
  return near(steps.at(-1)!, g.w, g.h).includes(i) ? [...steps, i] : steps;
}

export function pathStatus(g: MosaicGrid, steps: number[]): 'none' | 'going' | 'wrong' | 'done' {
  if (!steps.length) return 'none';
  const seq = g.sequence!;
  if (steps.some((i, k) => g.cells[i] !== seq[k % seq.length])) return 'wrong';
  return steps.at(-1)! < g.w ? 'done' : 'going';
}

/** The main process holds this while a puzzle handout is active. */
export interface ActivePuzzle {
  grid: MosaicGrid;
  play: Play;
  /** Vault-relative path of the sketch handout to rewrite after each tap. */
  handout: string;
}

/** Apply a cell tap: returns the updated Play state. */
export function applyTap(grid: MosaicGrid, play: Play, cell: number): Play {
  if (grid.kind === 'switches') return { cells: press(play.cells ?? grid.cells, grid.w, cell) };
  if (grid.kind === 'mosaic') return { placed: placeNext(grid, play.placed ?? {}, cell) };
  return { steps: stepOn(grid, play.steps ?? [], cell) };
}

// --- Drawing -----------------------------------------------------------------------------------------------------

const SHAPE = 'landscape';
const ASPECT = NOTE_SHAPES[SHAPE].aspect;
const TILE = '#e9dcc0';
const EDGE = '#6d4c41';
const LIGHT = '#f2c41b';
const DARK = '#2b3a55';
const MARK = '#c62828';

// Where the grid lies: x, y of the top left corner (fractions of width and height), a cell's side (of width).
export function layout(g: MosaicGrid) {
  const below = g.kind === 'mosaic' ? 1.6 : g.kind === 'path' ? 1.2 : 0;
  const above = g.kind === 'path' ? 1.6 : 0;
  const cell = Math.min(0.7 / g.w, 0.82 / ((g.h + below + above) * ASPECT));
  const x = (1 - cell * g.w) / 2;
  const y = (1 - cell * ASPECT * (g.h + below + above)) / 2 + above * cell * ASPECT;
  return { x, y, cell, aspect: ASPECT };
}

/** The cell under a point of the canvas (fractions), or -1. */
export function cellAt(g: MosaicGrid, fx: number, fy: number): number {
  const { x, y, cell, aspect } = layout(g);
  const c = Math.floor((fx - x) / cell);
  const r = Math.floor((fy - y) / (cell * aspect));
  return c >= 0 && c < g.w && r >= 0 && r < g.h ? r * g.w + c : -1;
}

function signItems(s: Sign, cx: number, cy: number, size: number, faint = false): SketchItem[] {
  const color = faint ? '#8a8a8a' : SIGN_COLOR[s]!;
  const r = size * 0.3;
  const ry = r * ASPECT;
  const width = size * 0.09;
  const box = { x1: cx - r, y1: cy - ry, x2: cx + r, y2: cy + ry };
  switch (SIGNS[s]) {
    case 'circle':
      return [{ t: 'ellipse', color, width, ...box, fill: 'solid' }];
    case 'ring':
      return [{ t: 'ellipse', color, width, ...box, fill: 'none' }];
    case 'square':
      return [{ t: 'rect', color, width, ...box, fill: 'solid' }];
    case 'frame':
      return [{ t: 'rect', color, width, ...box, fill: 'none' }];
    case 'cross':
      return [
        { t: 'line', color, width, x1: box.x1, y1: box.y1, x2: box.x2, y2: box.y2, fill: 'none' },
        { t: 'line', color, width, x1: box.x1, y1: box.y2, x2: box.x2, y2: box.y1, fill: 'none' },
      ];
    default: {
      const p = [[cx, cy - ry], [cx + r, cy], [cx, cy + ry], [cx - r, cy]] as const;
      return p.map(([x1, y1], i) => ({ t: 'line' as const, color, width, x1, y1, x2: p[(i + 1) % 4]![0], y2: p[(i + 1) % 4]![1], fill: 'none' as const }));
    }
  }
}

function tile(x: number, y: number, size: number, fill = TILE): SketchItem {
  const pad = size * 0.04;
  return { t: 'rect', color: EDGE, width: size * 0.03, x1: x + pad, y1: y + pad * ASPECT, x2: x + size - pad, y2: y + (size - pad) * ASPECT, fill: 'solid', fillColor: fill };
}

/** The picture; `answer` — with the solution marked (for the GM), `play` — what the players did. */
export function mosaicSketch(grid: MosaicGrid, answer = false, play: Play = {}): Sketch {
  const g = grid.kind === 'switches' && play.cells ? { ...grid, cells: play.cells } : grid;
  const placed = play.placed ?? {};
  const sk = newSketch({ kind: 'paper', paper: 'parchment', edge: 'straight', shape: SHAPE });
  const { x, y, cell } = layout(g);
  const items: SketchItem[] = [];
  const at = (i: number) => ({ cx: x + (i % g.w + 0.5) * cell, cy: y + (Math.floor(i / g.w) + 0.5) * cell * ASPECT, x: x + (i % g.w) * cell, y: y + Math.floor(i / g.w) * cell * ASPECT });

  g.cells.forEach((v, i) => {
    const p = at(i);
    if (g.kind === 'switches') {
      items.push(tile(p.x, p.y, cell, v ? LIGHT : DARK));
      return;
    }
    if (v < 0 && placed[i] !== undefined) {
      items.push(tile(p.x, p.y, cell), ...signItems(placed[i]!, p.cx, p.cy, cell));
      return;
    }
    if (v < 0) {
      items.push({ t: 'rect', color: EDGE, width: cell * 0.02, x1: p.x + cell * 0.08, y1: p.y + cell * 0.08 * ASPECT, x2: p.x + cell * 0.92, y2: p.y + cell * 0.92 * ASPECT, fill: 'tint', fillColor: '#6d4c41' });
      if (answer && g.solution) items.push(...signItems(g.solution[i]!, p.cx, p.cy, cell * 0.8));
      return;
    }
    items.push(tile(p.x, p.y, cell), ...signItems(v, p.cx, p.cy, cell));
  });

  if (g.kind === 'mosaic' && g.loose) {
    const s = Math.min(cell * 0.8, 0.9 / g.loose.length);
    const ly = y + (g.h + 0.5) * cell * ASPECT;
    const left = [...g.loose];
    for (const v of Object.values(placed)) if (left.includes(v)) left.splice(left.indexOf(v), 1);
    const lx = (1 - s * left.length) / 2;
    left.forEach((v, k) => items.push(tile(lx + k * s, ly, s * 0.92), ...signItems(v, lx + k * s + s * 0.46, ly + s * 0.46 * ASPECT, s * 0.92)));
  }
  if (g.kind === 'path' && g.sequence) {
    const s = cell * 0.8;
    const n = g.sequence.length + 1;
    const sx = (1 - s * (n * 1.5 - 0.5)) / 2;
    const sy = y - 1.4 * cell * ASPECT;
    [...g.sequence, g.sequence[0]!].forEach((v, k) => {
      const px = sx + k * s * 1.5;
      items.push(tile(px, sy, s, k === n - 1 ? '#d8cfbd' : TILE), ...signItems(v, px + s / 2, sy + (s / 2) * ASPECT, s, k === n - 1));
      if (k < n - 1) items.push({ t: 'arrow', color: EDGE, width: s * 0.05, x1: px + s * 1.05, y1: sy + (s / 2) * ASPECT, x2: px + s * 1.45, y2: sy + (s / 2) * ASPECT, fill: 'none' });
    });
    const mid = x + (g.w * cell) / 2;
    const bottom = y + g.h * cell * ASPECT;
    items.push({ t: 'arrow', color: EDGE, width: cell * 0.05, x1: mid, y1: bottom + cell * 1.0 * ASPECT, x2: mid, y2: bottom + cell * 0.25 * ASPECT, fill: 'none' });
  }
  if (g.kind === 'path' && play.steps?.length) {
    const seq = g.sequence!;
    play.steps.forEach((i, k) => {
      const p = at(i);
      const wrong = g.cells[i] !== seq[k % seq.length];
      items.push({ t: 'rect', color: wrong ? MARK : '#5d4037', width: cell * 0.06, x1: p.x + cell * 0.1, y1: p.y + cell * 0.1 * ASPECT, x2: p.x + cell * 0.9, y2: p.y + cell * 0.9 * ASPECT, fill: 'tint', fillColor: wrong ? MARK : '#8d6e63' });
    });
  }
  if (answer && g.kind === 'path' && g.path) {
    const pts = g.path.flatMap((i) => [at(i).cx, at(i).cy]);
    items.push({ t: 'pen', color: MARK, width: cell * 0.25, points: pts, marker: true });
  }
  if (answer && g.kind === 'switches' && g.presses) {
    for (const i of g.presses) {
      const p = at(i);
      items.push({ t: 'ellipse', color: MARK, width: cell * 0.07, x1: p.x + cell * 0.2, y1: p.y + cell * 0.2 * ASPECT, x2: p.x + cell * 0.8, y2: p.y + cell * 0.8 * ASPECT, fill: 'none' });
    }
  }
  return { ...sk, items };
}

/** The grid as a Markdown table (the journal); `answer` — the solution filled in. */
export function mosaicTable(g: MosaicGrid, answer = false): string {
  const glyph = (v: number, i: number) => {
    if (g.kind === 'switches') return answer && g.presses?.includes(i) ? (v ? '◉' : '◎') : v ? '○' : '●';
    if (v < 0) return answer && g.solution ? `(${SIGN_GLYPH[g.solution[i]!]})` : '·';
    return answer && g.path?.includes(i) ? `**${SIGN_GLYPH[v]}**` : SIGN_GLYPH[v]!;
  };
  const rows: string[] = [];
  for (let r = 0; r < g.h; r++) rows.push(`| ${g.cells.slice(r * g.w, r * g.w + g.w).map((v, c) => glyph(v, r * g.w + c)).join(' | ')} |`);
  return [`| ${Array(g.w).fill(' ').join(' | ')} |`, `|${Array(g.w).fill('---').join('|')}|`, ...rows].join('\n');
}
