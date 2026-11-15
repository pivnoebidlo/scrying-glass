// Tile puzzle generation (mosaic, path, switches). The game types, play functions and drawing live in shared/riddles.ts.
import { shuffle, type Rand } from './logic';
import {
  near,
  press,
  SIGNS,
  type MosaicGrid,
} from '../../../shared/riddles';

export type { Sign, MosaicKind, MosaicGrid, Play } from '../../../shared/riddles';
export { SIGNS, SIGN_COLOR, SIGN_GLYPH, near, press, placeNext, mosaicStatus, stepOn, pathStatus, applyTap, cellAt, layout, mosaicSketch, mosaicTable } from '../../../shared/riddles';

/** How many ways the holes (-1) fill so that every row and column has each sign once; stops at `cap`. */
export function latinCompletions(cells: number[], n: number, cap = 2): number {
  const g = [...cells];
  const holes = g.map((v, i) => (v < 0 ? i : -1)).filter((i) => i >= 0);
  let count = 0;
  const fits = (i: number, v: number) => {
    const r = Math.floor(i / n);
    const c = i % n;
    for (let k = 0; k < n; k++) if (g[r * n + k] === v || g[k * n + c] === v) return false;
    return true;
  };
  const go = (h: number) => {
    if (count >= cap) return;
    if (h === holes.length) return void count++;
    const i = holes[h]!;
    for (let v = 0; v < n; v++) {
      if (!fits(i, v)) continue;
      g[i] = v;
      go(h + 1);
      g[i] = -1;
    }
  };
  go(0);
  return count;
}

export function makeMosaic(n: number, holes: number, decoys: number, rand: Rand): MosaicGrid {
  const rows = shuffle([...Array(n).keys()], rand);
  const cols = shuffle([...Array(n).keys()], rand);
  const signs = shuffle([...SIGNS.keys()], rand).slice(0, n);
  const solution = Array.from({ length: n * n }, (_, i) => signs[(rows[Math.floor(i / n)]! + cols[i % n]!) % n]!);
  const cells = [...solution];
  const sign = (v: number) => signs.indexOf(v);
  for (const i of shuffle([...cells.keys()], rand)) {
    if (cells.filter((v) => v < 0).length >= holes) break;
    const keep = cells[i]!;
    cells[i] = -1;
    if (latinCompletions(cells.map((v) => (v < 0 ? -1 : sign(v))), n) !== 1) cells[i] = keep;
  }
  const out = cells.map((v, i) => (v < 0 ? solution[i]! : -1)).filter((v) => v >= 0);
  const others = [...SIGNS.keys()].filter((s) => !signs.includes(s));
  const extra = Array.from({ length: decoys }, () => (others.length && rand() < 0.5 ? others[Math.floor(rand() * others.length)]! : signs[Math.floor(rand() * n)]!));
  return { kind: 'mosaic', w: n, h: n, cells, loose: shuffle([...out, ...extra], rand), solution };
}

// --- Path ---------------------------------------------------------------------------------------------------------

/** The ways from the near row to the far one stepping on the signs in order; stops at `cap`. */
export function pathWays(g: MosaicGrid, cap = 2): number[][] {
  const seq = g.sequence!;
  const start = [...Array(g.w).keys()].map((c) => (g.h - 1) * g.w + c);
  const ways: number[][] = [];
  const go = (steps: number[]) => {
    if (ways.length >= cap) return;
    const i = steps.at(-1)!;
    if (i < g.w) return void ways.push(steps);
    for (const j of near(steps.at(-1)!, g.w, g.h)) {
      if (steps.includes(j)) continue;
      if (g.cells[j] !== seq[steps.length % seq.length]) continue;
      go([...steps, j]);
    }
  };
  for (const s of start) if (g.cells[s] === seq[0]) go([s]);
  return ways;
}

function walk(w: number, h: number, rand: Rand): number[] {
  let c = Math.floor(rand() * w);
  const out = [(h - 1) * w + c];
  for (let r = h - 1; r > 0; r--) {
    const run = Math.floor(rand() * w);
    const dir = rand() < 0.5 ? -1 : 1;
    for (let k = 0; k < run; k++) {
      // Not along the row just left: that would touch the way and give a shortcut.
      if (c + dir < 0 || c + dir >= w) break;
      c += dir;
      out.push(r * w + c);
    }
    out.push((r - 1) * w + c);
  }
  return out;
}

export function makePath(w: number, h: number, length: number, decoys: number, careful: boolean, rand: Rand): MosaicGrid {
  const signs = shuffle([...SIGNS.keys()], rand);
  const sequence = signs.slice(0, length);
  const pool = signs.slice(0, length + decoys);
  for (let tries = 0; tries < 400; tries++) {
    const path = walk(w, h, rand);
    const cells: number[] = Array(w * h).fill(-1);
    path.forEach((i, k) => (cells[i] = sequence[k % length]!));
    const on = new Map(path.map((i, k) => [i, k]));
    for (let i = 0; i < cells.length; i++) {
      if ((cells[i] ?? -1) >= 0) continue;
      const bad = new Set<number>();
      if (careful || tries > 200) {
        for (const j of near(i, w, h)) if (on.has(j)) bad.add(sequence[(on.get(j)! + 1) % length]!);
        if (i >= (h - 1) * w) bad.add(sequence[0]!);
      }
      const ok = pool.filter((s) => !bad.has(s));
      const from = ok.length ? ok : pool;
      cells[i] = from[Math.floor(rand() * from.length)]!;
    }
    const g: MosaicGrid = { kind: 'path', w, h, cells, sequence, path };
    const ways = pathWays(g);
    if (ways.length === 1 && ways[0]!.join() === path.join()) return g;
  }
  // Practically never: a straight way up.
  const path = Array.from({ length: h }, (_, r) => (h - 1 - r) * w);
  const cells = Array.from({ length: w * h }, (_, i) => (i % w === 0 ? sequence[(h - 1 - Math.floor(i / w)) % length]! : pool[length] ?? sequence[1]!));
  return { kind: 'path', w, h, cells, sequence, path };
}

/** The fewest presses that make every slab light. */
export function solveSwitches(cells: number[], n: number): number[] | null {
  const size = n * n;
  const toggle = [...Array(size).keys()].map((i) => [i, ...near(i, n, n)].reduce((m, j) => m | (1 << j), 0));
  const dark = cells.reduce((m, v, i) => (v ? m : m | (1 << i)), 0);
  const eff = new Uint32Array(1 << size);
  let best = -1;
  let bestCount = Infinity;
  for (let mask = 1; mask < 1 << size; mask++) {
    const low = mask & -mask;
    eff[mask] = eff[mask & (mask - 1)]! ^ toggle[31 - Math.clz32(low)]!;
    if (eff[mask] !== dark) continue;
    const count = [...Array(size).keys()].filter((i) => mask & (1 << i)).length;
    if (count < bestCount) (best = mask), (bestCount = count);
  }
  if (dark === 0) return [];
  return best < 0 ? null : [...Array(size).keys()].filter((i) => best & (1 << i));
}

export function makeSwitches(n: number, presses: number, rand: Rand): MosaicGrid {
  for (let tries = 0; tries < 50; tries++) {
    const picked = shuffle([...Array(n * n).keys()], rand).slice(0, presses);
    const cells = picked.reduce((g, i) => press(g, n, i), Array(n * n).fill(1) as number[]);
    const best = solveSwitches(cells, n);
    if (best && best.length >= Math.max(2, presses - 1)) return { kind: 'switches', w: n, h: n, cells, presses: best };
  }
  const cells = press(press(Array(n * n).fill(1) as number[], n, 0), n, n * n - 1);
  return { kind: 'switches', w: n, h: n, cells, presses: [0, n * n - 1] };
}
