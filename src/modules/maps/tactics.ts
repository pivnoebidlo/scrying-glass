import { shapeOf } from './grid';
import type { Grid } from './types';
import type { TokenView } from './tokens';

export interface Point { x: number; y: number }
export interface Size { w: number; h: number }
export type Segment = { a: Point; b: Point };
export const templates = ['ruler', 'circle', 'cone', 'square', 'rectangle'] as const;
export const POISON_COLOR = '#88df36';
export const cloudColor = (color?: string) =>
  color && /^#[a-f0-9]{6}$/i.test(color) ? color.toLowerCase() : POISON_COLOR;
export const fields = ['fire', 'poison', 'magic'] as const;
export const tacticalTools = [...templates, 'wall', 'door', 'light'] as const;
export const tools = [...tacticalTools, ...fields] as const;
export type Tactic = typeof tools[number];
export type Feature = Segment & { id: string; kind: Tactic; open?: boolean; extinguished?: boolean; color?: string; square?: boolean; heightRatio?: number };
export interface Tactics {
  features?: Feature[];
  vision?: boolean;
  requireLight?: boolean;
  remember?: boolean;
  memoryId?: string;
  night?: boolean;
  nightOpacity?: number;
  range?: number;
  instant?: boolean;
  share?: boolean;
  feet?: boolean;
}
export type Edit =
  | { add: Feature }
  | { remove: string }
  | { moveSelection: string[]; delta: Point; templates?: boolean }
  | { resizeBox: string; box: AreaBox }
  | { removeSelection: string[]; templates?: boolean }
  | { moveField: string; center: Point }
  | { recolorCloud: string; color: string }
  | { toggleLight: string }
  | { memory: 'enable' | 'disable' | 'reset'; id: string }
  | { toggle: string }
  | { settings: Omit<Tactics, 'features'> }
  | 'clearTemplates' | 'undo';

export const template = (f: Feature) => templates.some(k => k === f.kind);
export const field = (f: Feature) => fields.some(k => k === f.kind);
// Height / width in map pixels. Older squares have only the square flag.
export const boxRatio = (f: Feature) => f.square ? 1 : f.heightRatio ?? 0;
export const darkness = (f: Feature) => f.kind === 'poison' && f.color === '#000000';
export const solid = (f: Feature) => f.kind === 'wall' || (f.kind === 'door' && !f.open);
export const pixel = (p: Point, img: Size) => ({ x: p.x * img.w, y: p.y * img.h });
export const pixels = (s: Segment, img: Size) => ({ a: pixel(s.a, img), b: pixel(s.b, img) });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const lengthInCells = (s: Segment, img: Size, cells: number) =>
  distance(pixel(s.a, img), pixel(s.b, img)) * cells / img.w;

export const defaultTorch = { lit: false, radius: 6, color: '#ffad42' };
export const torchRadius = (v: number) => Number.isFinite(v) ? Math.min(60, Math.max(1, v)) : defaultTorch.radius;
export const opacity = (v = 83) => Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 83;

// Resolve carried lights at the current animation frame, without persisting transient positions.
export function lightSources(features: Feature[], tokens: TokenView[], cells: number) {
  const sources = features.filter(f => f.kind === 'light' && !f.extinguished);
  for (const { id, x, y, hidden, torch } of tokens) {
    if (hidden || !torch?.lit) continue;
    sources.push({ id, kind: 'light', color: torch.color, a: { x, y },
      b: { x: x + torchRadius(torch.radius) / cells, y } });
  }
  return sources;
}

export function editTactics(current: Tactics = {}, op: Edit): Tactics {
  const list = current.features ?? [];
  if (op === 'undo') return { ...current, features: list.slice(0, -1) };
  if (op === 'clearTemplates') return { ...current, features: list.filter(f => !template(f)) };
  if ('memory' in op) {
    if (op.memory === 'reset') return { ...current, memoryId: op.id };
    return { ...current, remember: op.memory === 'enable', memoryId: current.memoryId ?? op.id };
  }
  if ('settings' in op) {
    const next = { ...current, ...op.settings };
    if (next.range !== undefined) next.range = Math.min(60, Math.max(1, next.range || 1));
    if (next.nightOpacity !== undefined) next.nightOpacity = opacity(next.nightOpacity);
    return next;
  }
  if ('resizeBox' in op) {
    const { a, b, heightRatio, square } = op.box;
    if (!validSegment(op.box) || (!square && !(heightRatio && Number.isFinite(heightRatio) && heightRatio > 0))) return current;
    return { ...current, features: list.map(f => f.id === op.resizeBox && boxRatio(f) && !!square === !!f.square
      ? { ...f, a, b, heightRatio: square ? undefined : heightRatio } : f) };
  }
  if ('moveSelection' in op) return { ...current, features: moveSelection(list, new Set(op.moveSelection), op.delta, op.templates) };
  if ('removeSelection' in op) {
    const ids = new Set(op.removeSelection);
    const eligible = op.templates ? template : lightingFeature;
    return { ...current, features: list.filter(f => !eligible(f) || !ids.has(f.id)) };
  }
  if ('moveField' in op) return { ...current, features: list.map(f =>
    f.id === op.moveField && (field(f) || f.kind === 'light') ? moveField(f, op.center) : f) };
  if ('recolorCloud' in op) return { ...current, features: list.map(f =>
    f.kind === 'poison' && f.id === op.recolorCloud ? { ...f, color: cloudColor(op.color) } : f) };
  if ('toggleLight' in op) return { ...current, features: list.map(f =>
    f.kind === 'light' && f.id === op.toggleLight ? { ...f, extinguished: !f.extinguished } : f) };
  if ('toggle' in op) return { ...current, features: list.map(f =>
    f.kind === 'door' && f.id === op.toggle ? { ...f, open: !f.open } : f) };
  if ('remove' in op) return { ...current, features: list.filter(f => f.id !== op.remove) };
  const f = op.add;
  if ((f.kind === 'square' && !f.square) || (f.kind === 'rectangle' && !f.heightRatio)) return current;
  if (f.square && ((!field(f) && f.kind !== 'square') || f.heightRatio !== undefined)) return current;
  if (f.heightRatio !== undefined && ((!field(f) && f.kind !== 'rectangle') || !Number.isFinite(f.heightRatio) || f.heightRatio <= 0)) return current;
  if (!tools.includes(f.kind) || !validSegment(f) || list.some(x => x.id === f.id)) return current;
  return { ...current, features: [...list, f] };
}

const validSegment = ({ a, b }: Segment) => distance(a, b) > 0 &&
  [a.x, a.y, b.x, b.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);

export const lightingFeature = (f: Feature) => f.kind === 'wall' || f.kind === 'door' || f.kind === 'light';

// The second point of a light describes its radius and may be outside the map.
const anchors = (f: Feature) => f.kind === 'light' ? [f.a] : [f.a, f.b];

export function lightingInBox(features: Feature[], start: Point, end: Point) {
  const left = Math.min(start.x, end.x), right = Math.max(start.x, end.x);
  const top = Math.min(start.y, end.y), bottom = Math.max(start.y, end.y);
  return features.filter(f => lightingFeature(f) && anchors(f).every(p =>
    p.x >= left && p.x <= right && p.y >= top && p.y <= bottom)).map(f => f.id);
}

export function moveSelection(features: Feature[], ids: ReadonlySet<string>, delta: Point, templatesOnly = false): Feature[] {
  if (!Number.isFinite(delta.x) || !Number.isFinite(delta.y)) return features;
  const included = (f: Feature) => ids.has(f.id) && (templatesOnly ? template(f) : lightingFeature(f));
  // One bounded translation keeps shared endpoints together at the map edge.
  let { x, y } = delta;
  for (const f of features) {
    if (!included(f)) continue;
    for (const p of anchors(f)) {
      x = Math.max(-p.x, Math.min(1 - p.x, x));
      y = Math.max(-p.y, Math.min(1 - p.y, y));
    }
  }
  if (!x && !y) return features;
  const translate = (p: Point) => ({ x: p.x + x, y: p.y + y });
  return features.map(f => included(f) ? { ...f, a: translate(f.a), b: translate(f.b) } : f);
}

// The second point encodes radius, so it may extend past the map on a move.
export function moveField(f: Feature, center: Point): Feature {
  if (!Number.isFinite(center.x) || !Number.isFinite(center.y)) return f;
  const a = { x: Math.max(0, Math.min(1, center.x)), y: Math.max(0, Math.min(1, center.y)) };
  return { ...f, a, b: { x: a.x + (f.b.x - f.a.x), y: a.y + (f.b.y - f.a.y) } };
}

// Handles take priority over overlapping interiors, newest first.
export function fieldAt(zones: Feature[], point: Point, img: Size, tolerance: number, handlesOnly = false) {
  const p = pixel(point, img);
  let interior: Feature | undefined;
  for (let i = zones.length - 1; i >= 0; i--) {
    const f = zones[i]!;
    const { a, b } = pixels(f, img);
    const d = distance(p, a);
    if (d <= tolerance) return f;
    if (handlesOnly || interior) continue;
    const ratio = boxRatio(f), r = distance(a, b);
    if (ratio ? Math.abs(p.x - a.x) <= r + tolerance && Math.abs(p.y - a.y) <= r * ratio + tolerance
              : d <= r + tolerance) interior = f;
  }
  return interior;
}

// A square uses the same centre and radius as a circle, measured to a side.
export function squareArea(a: Point, side: number, cells: number) {
  const radius = Math.min(1, side / cells) / 2;
  return { a, b: { x: a.x + (a.x > .5 ? -radius : radius), y: a.y }, square: true };
}

export function rectangleArea(a: Point, width: number, height: number, cells: number) {
  const { b } = squareArea(a, width, cells);
  return { a, b, heightRatio: height / width };
}

export type AreaBox = Segment & { square?: boolean; heightRatio?: number };

// Drag in image pixels: a square must remain square on wide and portrait maps.
// Snap corners to the actual grid origin only when square grid lines are visible.
export function dragBox(start: Point, end: Point, square: boolean, img: Size, grid: Grid): AreaBox | undefined {
  const step = grid.on && shapeOf(grid) === 'square' ? img.w / grid.cells : 0;
  function axis(v: number, size: number, offset = 0) {
    const value = step ? (Math.round(v * size / step - offset) + offset) * step : v * size;
    return Math.max(0, Math.min(size, value));
  }
  const x = axis(start.x, img.w, grid.ox), y = axis(start.y, img.h, grid.oy);
  let dx = axis(end.x, img.w, grid.ox) - x, dy = axis(end.y, img.h, grid.oy) - y;
  if (square) {
    const sx = Math.sign(dx || end.x - start.x) || 1, sy = Math.sign(dy || end.y - start.y) || 1;
    const side = Math.min(Math.max(Math.abs(dx), Math.abs(dy)), sx > 0 ? img.w - x : x, sy > 0 ? img.h - y : y);
    dx = sx * side;
    dy = sy * side;
  }
  if (Math.abs(dx) < 1e-6 || Math.abs(dy) < 1e-6) return;
  const a = { x: (x + dx/2) / img.w, y: (y + dy/2) / img.h };
  const b = { x: (x + dx) / img.w, y: a.y };
  return square ? { a, b, square: true } : { a, b, heightRatio: Math.abs(dy / dx) };
}

export function boxCorners(f: Feature, img: Size) {
  const w = distance(pixel(f.a, img), pixel(f.b, img)), h = w * boxRatio(f);
  return [-1, 1].flatMap(x => [-1, 1].map(y => ({ x: f.a.x + x*w/img.w, y: f.a.y + y*h/img.h })));
}

export function templatesInBox(features: Feature[], start: Point, end: Point, img: Size) {
  const inside = (p: Point) => p.x >= Math.min(start.x, end.x) && p.x <= Math.max(start.x, end.x)
    && p.y >= Math.min(start.y, end.y) && p.y <= Math.max(start.y, end.y);
  return features.filter(f => template(f) && (boxRatio(f) ? boxCorners(f, img) : anchors(f)).every(inside)).map(f => f.id);
}

export function templateAt(features: Feature[], point: Point, img: Size, tolerance: number, interior: boolean) {
  const p = pixel(point, img);
  for (let i = features.length - 1; i >= 0; i--) {
    const f = features[i]!;
    if (!template(f)) continue;
    const s = pixels(f, img), r = distance(s.a, s.b), d = distance(p, s.a);
    if (d <= tolerance) return f;
    if (boxRatio(f)) {
      const edge = Math.max(Math.abs(p.x - s.a.x) - r, Math.abs(p.y - s.a.y) - r * boxRatio(f));
      if ((interior ? edge : Math.abs(edge)) <= tolerance) return f;
    } else if (f.kind === 'circle') {
      if ((interior ? d - r : Math.abs(d - r)) <= tolerance) return f;
    } else if (f.kind === 'cone') {
      const angle = Math.atan2(s.b.y-s.a.y, s.b.x-s.a.x);
      const side = (t: number) => ({ x: s.a.x + r*Math.cos(t), y: s.a.y + r*Math.sin(t) });
      const inAngle = Math.cos(Math.atan2(p.y-s.a.y, p.x-s.a.x) - angle) >= Math.cos(Math.PI/6);
      if ((inAngle && (interior ? d-r : Math.abs(d-r)) <= tolerance) ||
          [-1, 1].some(sign => segmentDistance(p, { a: s.a, b: side(angle + sign*Math.PI/6) }) <= tolerance)) return f;
    } else if (segmentDistance(p, s) <= tolerance) return f;
  }
}

export function segmentDistance(p: Point, { a, b }: Segment) {
  const x = b.x - a.x, y = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x*x + y*y || 1)));
  return Math.hypot(a.x + x*t - p.x, a.y + y*t - p.y);
}

export function hit(features: Feature[], point: Point, img: Size, tolerance: number, doorOnly = false) {
  const p = pixel(point, img);
  return [...features].reverse().find(f => {
    if (doorOnly && f.kind !== 'door') return false;
    const s = pixels(f, img);
    const ratio = boxRatio(f);
    if (ratio && field(f)) {
      const r = distance(s.a, s.b);
      const edge = Math.max(Math.abs(p.x - s.a.x) - r, Math.abs(p.y - s.a.y) - r * ratio);
      return distance(p, s.a) <= tolerance || Math.abs(edge) <= tolerance;
    }
    if (segmentDistance(p, s) <= tolerance) return true;
    return (field(f) || f.kind === 'circle' || f.kind === 'light') &&
      Math.abs(distance(s.a, p) - distance(s.a, s.b)) <= tolerance;
  });
}

// Intersect a ray with the closed portions of the map in image pixels.
export function rayLimit(p: Point, dx: number, dy: number, radius: number, walls: Segment[]) {
  let limit = radius;
  for (const { a, b } of walls) {
    const sx = b.x - a.x, sy = b.y - a.y;
    const det = dx * sy - dy * sx;
    if (Math.abs(det) < 1e-10) continue;
    const x = a.x - p.x, y = a.y - p.y;
    const t = (x * sy - y * sx) / det;
    const u = (x * dy - y * dx) / det;
    if (t > 0 && t < limit && u >= 0 && u <= 1) limit = t;
  }
  return limit;
}

// Sample both sides of each visible corner so narrow doorways survive zoom.
export function sight(p: Point, radius: number, walls: Segment[]) {
  const nearby = walls.filter(w => segmentDistance(p, w) <= radius);
  const angles = Array.from({ length: 128 }, (_, i) => (i / 64 - 1) * Math.PI);
  for (const { a, b } of nearby) for (const q of [a, b]) {
    const angle = Math.atan2(q.y - p.y, q.x - p.x);
    angles.push(angle - 1e-6, angle, angle + 1e-6);
  }
  return angles.sort((a, b) => a - b).map(angle => {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const r = rayLimit(p, dx, dy, radius, nearby);
    return { x: p.x + r * dx, y: p.y + r * dy };
  });
}

// Only animate a continuously visible token, never its first appearance or a jump through a wall.
export function tokenMotion(from: TokenView[], to: TokenView[], features: Feature[] = [], visible: (p: TokenView) => boolean = () => true) {
  const prev = new Map(from.map(t => [t.id, t]));
  const walls = features.filter(solid);
  const starts = to.map(t => {
    const p = prev.get(t.id);
    return p && !p.hidden && !t.hidden && distance(p, t) &&
      rayLimit(p, t.x - p.x, t.y - p.y, 1, walls) === 1 && visible(p) && visible(t) ? p : null;
  });
  if (!starts.some(Boolean)) return null;
  return (progress: number) => {
    const k = progress * progress * (3 - 2 * progress);
    return to.map((t, i) => {
      const p = starts[i];
      return p ? { ...t, x: p.x + k * (t.x - p.x), y: p.y + k * (t.y - p.y) } : t;
    });
  };
}
