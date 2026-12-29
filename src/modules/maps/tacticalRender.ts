import { boxRatio, darkness, distance, field, lengthInCells, pixel, pixels, sight, solid, template, type Feature, type Point, type Size, type Tactics } from './tactics';
import type { Xf } from './render';
import type { TokenView } from './tokens';

const TAU = Math.PI * 2;
const screen = (p: Point, xf: Xf) => ({ x: xf.ox + p.x * xf.s, y: xf.oy + p.y * xf.s });
const buffers = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function buffer(c: CanvasRenderingContext2D) {
  let el = buffers.get(c.canvas);
  if (!el) {
    el = document.createElement('canvas');
    buffers.set(c.canvas, el);
  }
  if (el.width !== c.canvas.width || el.height !== c.canvas.height) {
    el.width = c.canvas.width;
    el.height = c.canvas.height;
  }
  const b = el.getContext('2d')!;
  b.clearRect(0, 0, el.width, el.height);
  return b;
}

function polygon(points: Point[], xf: Xf) {
  const shape = new Path2D();
  for (const p of points) shape.lineTo(p.x * xf.s + xf.ox, p.y * xf.s + xf.oy);
  shape.closePath();
  return shape;
}

function lights(c: CanvasRenderingContext2D, img: Size, xf: Xf, features: Feature[], night: boolean) {
  const sources = features.filter(f => f.kind === 'light');
  if (!night && !sources.length) return;
  const walls = features.filter(solid).map(w => pixels(w, img));
  const b = buffer(c);
  if (night) {
    b.fillStyle = 'rgba(2, 6, 25, .83)';
    b.fillRect(0, 0, b.canvas.width, b.canvas.height);
  }
  for (const f of sources) {
    const { a, b: end } = pixels(f, img);
    const radius = distance(a, end);
    if (!radius) continue;
    const p = screen(a, xf);
    const color = f.color && /^#[a-f0-9]{6}$/i.test(f.color) ? f.color : '#ff9b37';
    b.save();
    b.clip(polygon(sight(a, radius, walls), xf));
    const gradient = b.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * xf.s);
    gradient.addColorStop(0, color + 'ee');
    gradient.addColorStop(.16, color + '8a');
    gradient.addColorStop(.65, color + '42');
    gradient.addColorStop(1, color + '00');
    b.fillStyle = gradient;
    if (night) {
      b.globalCompositeOperation = 'destination-out';
      b.fillRect(0, 0, b.canvas.width, b.canvas.height);
      b.globalCompositeOperation = 'source-over';
    }
    b.globalAlpha = .66;
    b.fillRect(0, 0, b.canvas.width, b.canvas.height);
    b.restore();
  }
  // The smoke has its own opaque base below the grid. Keep light and night
  // from washing out the animated texture.
  for (const f of features) {
    if (!darkness(f)) continue;
    const a = screen(pixel(f.a, img), xf);
    const r = distance(a, screen(pixel(f.b, img), xf));
    const ratio = boxRatio(f);
    b.save();
    b.globalCompositeOperation = 'destination-out';
    b.fillStyle = '#000';
    b.beginPath();
    if (ratio) b.rect(a.x - r, a.y - r*ratio, r*2, r*2*ratio);
    else b.arc(a.x, a.y, r, 0, TAU);
    b.fill();
    b.restore();
  }
  c.drawImage(b.canvas, 0, 0);
}

export function drawTactics(c: CanvasRenderingContext2D, img: Size, xf: Xf, cells: number, config: Tactics | undefined,
  tokens: TokenView[], drawTokens: () => void, master = false, editing?: 'fields' | 'tactics', preview?: Feature, selected?: string) {
  if (!config && !preview) return drawTokens();
  const features = config?.features ?? [];
  const all = preview ? [...features, preview] : features;
  c.save();
  c.resetTransform();
  c.beginPath();
  c.rect(xf.ox, xf.oy, img.w * xf.s, img.h * xf.s);
  c.clip();
  lights(c, img, xf, all, !!config?.night);
  if (!master && config?.share) for (const f of features) {
    if (template(f)) drawFeature(c, f, img, xf, cells);
  }
  drawTokens();
  c.globalAlpha = 1;
  c.resetTransform();
  if (config?.vision) {
    const b = buffer(c);
    b.save();
    b.fillStyle = '#000';
    b.fillRect(0, 0, b.canvas.width, b.canvas.height);
    b.globalCompositeOperation = 'destination-out';
    const walls = all.filter(solid).map(w => pixels(w, img));
    const radius = (config.range ?? 6) * img.w / cells;
    for (const token of tokens) {
      if (token.hidden || token.side !== 'party') continue;
      b.fill(polygon(sight(pixel(token, img), radius, walls), xf));
    }
    b.restore();
    c.globalAlpha = master ? .48 : 1;
    c.drawImage(b.canvas, 0, 0);
  }
  c.restore();
  if (master) for (const f of all) {
    if (template(f) || (field(f) ? editing === 'fields' : editing === 'tactics')) drawFeature(c, f, img, xf, cells, f.id === selected);
  }
}

function drawFeature(c: CanvasRenderingContext2D, f: Feature, img: Size, xf: Xf, cells: number, selected = false) {
  const a = screen(pixel(f.a, img), xf), b = screen(pixel(f.b, img), xf);
  const r = distance(a, b), d = window.devicePixelRatio || 1;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const barrier = f.kind === 'wall' || f.kind === 'door';
  const color = selected ? '#ffda58' : f.kind === 'wall' ? '#ffd07d' : f.kind === 'door' ? (f.open ? '#66ffa0' : '#ff7364')
    : f.kind === 'light' ? '#fff1aa' : field(f) ? '#ffffff' : '#67ebff';
  c.save();
  c.resetTransform();
  c.strokeStyle = color;
  c.fillStyle = color + '2c';
  c.lineWidth = d * (barrier ? 4 : 2);
  if (f.open || field(f) || f.kind === 'light') c.setLineDash([6*d, 4*d]);
  c.beginPath();
  const ratio = field(f) ? boxRatio(f) : 0;
  if (ratio) {
    c.rect(a.x - r, a.y - r*ratio, 2*r, 2*r*ratio);
  } else if (f.kind === 'cone') {
    c.moveTo(a.x, a.y);
    c.arc(a.x, a.y, r, angle - Math.PI / 6, angle + Math.PI / 6);
    c.closePath();
    c.fill();
  } else if (!barrier && f.kind !== 'ruler') {
    c.arc(a.x, a.y, r, 0, TAU);
    if (f.kind === 'circle') c.fill();
  }
  if (!field(f)) { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
  c.stroke();
  for (const p of field(f) ? [a] : [a, b]) {
    c.beginPath();
    c.arc(p.x, p.y, (field(f) ? 5 : 3.5)*d, 0, TAU);
    if (field(f)) {
      c.setLineDash([]);
      c.strokeStyle = '#171a22';
      c.stroke();
    }
    c.fillStyle = color;
    c.fill();
  }
  if (template(f)) {
    const label = String(Math.round(lengthInCells(f, img, cells) * 10) / 10);
    c.font = 'bold ' + 14*d + 'px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(label).width + 16*d;
    const x = Math.max(w/2, Math.min(c.canvas.width - w/2, b.x));
    const y = b.y < 38*d ? b.y + 21*d : b.y - 21*d;
    c.fillStyle = '#071629eb';
    c.fillRect(x-w/2, y-12*d, w, 24*d);
    c.fillStyle = color;
    c.fillText(label, x, y);
  }
  c.restore();
}
