import type { TokenView } from './tokens';

export interface Point { x: number; y: number }
export interface Size { w: number; h: number }
export type Segment = { a: Point; b: Point };
export const templates = ['ruler', 'circle', 'cone'] as const;
export const POISON_COLOR = '#88df36';
export const cloudColor = (color?: string) =>
  color && /^#[a-f0-9]{6}$/i.test(color) ? color.toLowerCase() : POISON_COLOR;
export const fields = ['fire', 'poison', 'magic'] as const;
export const tacticalTools = [...templates, 'wall', 'door', 'light'] as const;
export const tools = [...tacticalTools, ...fields] as const;
export type Tactic = typeof tools[number];
export type Feature = Segment & { id: string; kind: Tactic; open?: boolean; color?: string; square?: boolean; heightRatio?: number };
export interface Tactics {
  features?: Feature[];
  vision?: boolean;
  night?: boolean;
  range?: number;
  instant?: boolean;
  share?: boolean;
}
export type Edit =
  | { add: Feature }
  | { remove: string }
  | { moveField: string; center: Point }
  | { recolorCloud: string; color: string }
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

export function editTactics(current: Tactics = {}, op: Edit): Tactics {
  const list = current.features ?? [];
  if (op === 'undo') return { ...current, features: list.slice(0, -1) };
  if (op === 'clearTemplates') return { ...current, features: list.filter(f => !template(f)) };
  if ('settings' in op) {
    const next = { ...current, ...op.settings };
    if (next.range !== undefined) next.range = Math.min(60, Math.max(1, next.range || 1));
    return next;
  }
  if ('moveField' in op) return { ...current, features: list.map(f =>
    f.id === op.moveField && field(f) ? moveField(f, op.center) : f) };
  if ('recolorCloud' in op) return { ...current, features: list.map(f =>
    f.kind === 'poison' && f.id === op.recolorCloud ? { ...f, color: cloudColor(op.color) } : f) };
  if ('toggle' in op) return { ...current, features: list.map(f =>
    f.kind === 'door' && f.id === op.toggle ? { ...f, open: !f.open } : f) };
  if ('remove' in op) return { ...current, features: list.filter(f => f.id !== op.remove) };
  const f = op.add;
  if (f.heightRatio !== undefined && (!field(f) || !Number.isFinite(f.heightRatio) || f.heightRatio <= 0)) return current;
  if (!tools.includes(f.kind) || [f.a.x, f.a.y, f.b.x, f.b.y].some(n => !Number.isFinite(n) || n < 0 || n > 1)
      || !distance(f.a, f.b) || list.some(x => x.id === f.id)) return current;
  return { ...current, features: [...list, f] };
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
