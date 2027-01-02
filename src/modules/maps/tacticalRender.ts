import { t } from '../../shared/i18n';
import type { SightMask } from './exploration';
import { visionPlan, type Disc } from './vision';
import { boxRatio, darkness, distance, field, lengthInCells, pixel, sight, template, type Feature, type Point, type Size, type Tactics } from './tactics';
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

function lights(c: CanvasRenderingContext2D, img: Size, xf: Xf, features: Feature[], plan: ReturnType<typeof visionPlan>,
  lit: Path2D, dark: Path2D) {
  const { walls, sources, night } = plan;
  if (!night && !sources.length) return;
  const b = buffer(c);
  if (night) {
    b.fillStyle = `rgba(2, 6, 25, ${night / 100})`;
    b.fillRect(0, 0, b.canvas.width, b.canvas.height);
    // Lift the night tint once, even where several heroes' darkvision overlaps.
    b.save();
    b.globalCompositeOperation = 'destination-out';
    b.fillStyle = 'rgba(0,0,0,.62)';
    b.fill(dark);
    b.restore();
  }
  for (const { center, radius, color: tint } of sources) {
    if (!radius) continue;
    const p = screen(center, xf);
    const color = tint && /^#[a-f0-9]{6}$/i.test(tint) ? tint : '#ff9b37';
    const footprint = polygon(sight(center, radius, walls), xf);
    if (plan.needsLight) lit.addPath(footprint);
    b.save();
    b.clip(footprint);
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
  tokens: TokenView[], drawTokens: (shown: TokenView[]) => void,
  memory?: (target: CanvasRenderingContext2D, fill: SightMask, signature: string) => void, master = false, editing?: 'fields' | 'lighting' | 'play', preview?: Feature, selected?: ReadonlySet<string>) {
  if (!config && !preview && !tokens.some(t => t.torch?.lit && !t.hidden)) return drawTokens(tokens);
  const features = config?.features ?? [];
  const all = preview ? [...features, preview] : features;
  c.save();
  c.resetTransform();
  c.beginPath();
  c.rect(xf.ox, xf.oy, img.w * xf.s, img.h * xf.s);
  c.clip();
  const plan = visionPlan(config ?? {}, tokens, img, cells, all);
  const area = (discs: Disc[]) => {
    const path = new Path2D();
    for (const d of discs) path.addPath(polygon(sight(d.center, d.radius, plan.walls), xf));
    return path;
  };
  const lit = new Path2D(), dark = area(plan.dark);
  lights(c, img, xf, all, plan, lit, dark);
  if (!master && config?.share) for (const f of features) {
    if (template(f)) drawFeature(c, f, img, xf, cells, config.feet);
  }
  // Keep the party's own markers visible even in pitch darkness. Manual fog is applied later.
  const separateParty = !master && plan.needsLight;
  drawTokens(master || !config?.vision ? tokens : tokens.filter(t =>
    !t.hidden && (t.side === 'party' ? !separateParty : plan.visible(t))));
  c.globalAlpha = 1;
  c.resetTransform();
  if (config?.vision) {
    const b = buffer(c);
    b.save();
    b.fillStyle = '#000';
    b.fillRect(0, 0, b.canvas.width, b.canvas.height);
    const normal = area(plan.normal);
    const fill: SightMask = ctx => {
      ctx.fill(dark);
      if (plan.needsLight) ctx.clip(lit);
      ctx.fill(normal);
    };
    if (memory) memory(b, fill, JSON.stringify([plan.normal, plan.dark, plan.walls, plan.needsLight ? plan.sources : null]));
    b.globalCompositeOperation = 'destination-out';
    fill(b);
    b.restore();
    c.globalAlpha = master ? .48 : 1;
    c.drawImage(b.canvas, 0, 0);
  }
  if (separateParty) {
    c.globalAlpha = 1;
    drawTokens(tokens.filter(t => t.side === 'party' && !t.hidden));
  }
  c.restore();
  if (master) for (const f of all) {
    if (template(f) || (field(f) ? editing === 'fields' : editing === 'lighting') || (editing === 'play' && (f.kind === 'door' || f.kind === 'light'))) {
      drawFeature(c, f, img, xf, cells, config?.feet, selected?.has(f.id), editing === 'play' && f.kind === 'light', f === preview);
    }
  }
}

// A CSS-animated SVG stroke in the editor can run without redrawing the map or
// recomputing sight. Coordinates and padding here are in CSS pixels.
export function selectionOutline(features: Feature[], ids: ReadonlySet<string>, img: Size, xf: Xf, dpr: number) {
  if (!ids.size) return '';
  const view = { ox: xf.ox / dpr, oy: xf.oy / dpr, s: xf.s / dpr };
  const paths: string[] = [];
  for (const f of features) {
    if (!ids.has(f.id)) continue;
    const a = screen(pixel(f.a, img), view), b = screen(pixel(f.b, img), view);
    const r = distance(a, b);
    if (f.kind === 'wall' || f.kind === 'door' || f.kind === 'ruler') {
      if (!r) continue;
      const x = (b.y - a.y) * 7 / r, y = (a.x - b.x) * 7 / r;
      paths.push(`M${a.x+x} ${a.y+y} L${b.x+x} ${b.y+y} A7 7 0 0 1 ${b.x-x} ${b.y-y} L${a.x-x} ${a.y-y} A7 7 0 0 1 ${a.x+x} ${a.y+y} Z`);
    } else if (f.kind === 'cone') {
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const side = (t: number) => `${a.x + r*Math.cos(t)} ${a.y + r*Math.sin(t)}`;
      paths.push(`M${a.x} ${a.y} L${side(angle-Math.PI/6)} A${r} ${r} 0 0 1 ${side(angle+Math.PI/6)} Z`);
    } else {
      const ratio = boxRatio(f);
      if (ratio) {
        const w = r + 3, h = r * ratio + 3;
        paths.push(`M${a.x-w} ${a.y-h} h${2*w} v${2*h} h${-2*w} Z`);
      } else {
        const radius = Math.max(f.kind === 'light' ? 13 : 7, r + 3);
        paths.push(`M${a.x-radius} ${a.y} a${radius} ${radius} 0 1 1 ${2*radius} 0 a${radius} ${radius} 0 1 1 ${-2*radius} 0 Z`);
      }
    }
  }
  return paths.join(' ');
}

export function measurement(f: Feature, img: Size, cells: number, feet = false) {
  const size = lengthInCells(f, img, cells) * (feet ? 5 : 1);
  const number = (v: number) => Math.round(v * 10) / 10;
  const ratio = boxRatio(f);
  const label = ratio ? `${number(size*2)} × ${number(size*2*ratio)}`
    : (f.kind === 'circle' || field(f) ? 'R ' : '') + number(size);
  return label + ' ' + t(feet ? 'maps.tactics.ft' : !ratio && number(size) === 1 ? 'maps.tactics.cell' : 'maps.tactics.cells');
}

function drawFeature(c: CanvasRenderingContext2D, f: Feature, img: Size, xf: Xf, cells: number, feet = false, selected = false, handleOnly = false, preview = false) {
  const a = screen(pixel(f.a, img), xf), b = screen(pixel(f.b, img), xf);
  const r = distance(a, b), d = window.devicePixelRatio || 1;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const barrier = f.kind === 'wall' || f.kind === 'door';
  const color = selected ? '#ffda58' : f.kind === 'wall' ? '#ffd07d' : f.kind === 'door' ? (f.open ? '#66ffa0' : '#ff7364')
    : f.kind === 'light' ? (f.extinguished ? '#b9bed0' : '#fff1aa') : field(f) ? '#ffffff' : '#67ebff';
  c.save();
  c.resetTransform();
  c.strokeStyle = color;
  c.fillStyle = color + '2c';
  c.lineWidth = d * (barrier ? 4 : 2);
  if (selected && barrier) {
    c.strokeStyle = '#211836';
    c.lineWidth = 9*d;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = 5*d;
  }
  if (!handleOnly) {
    if (f.open || field(f) || f.kind === 'light') c.setLineDash([6*d, 4*d]);
    c.beginPath();
    const ratio = boxRatio(f);
    if (ratio) {
      c.rect(a.x - r, a.y - r*ratio, 2*r, 2*r*ratio);
      if (template(f)) c.fill();
    } else if (f.kind === 'cone') {
      c.moveTo(a.x, a.y);
      c.arc(a.x, a.y, r, angle - Math.PI / 6, angle + Math.PI / 6);
      c.closePath();
      c.fill();
    } else if (!barrier && f.kind !== 'ruler') {
      c.arc(a.x, a.y, r, 0, TAU);
      if (f.kind === 'circle') c.fill();
    }
    if (!field(f) && !ratio) { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
    c.stroke();
    if (selected && ratio) {
      c.setLineDash([]);
      c.fillStyle = color;
      c.strokeStyle = '#171a22';
      for (const x of [a.x-r, a.x+r]) for (const y of [a.y-r*ratio, a.y+r*ratio]) {
        c.fillRect(x-4*d, y-4*d, 8*d, 8*d);
        c.strokeRect(x-4*d, y-4*d, 8*d, 8*d);
      }
    }
    for (const p of field(f) || ratio ? [a] : [a, b]) {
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
  }
  if (f.kind === 'light') {
    c.setLineDash([]);
    c.lineWidth = 2*d;
    c.strokeStyle = '#14131c';
    c.fillStyle = f.extinguished ? '#353748' : color;
    c.beginPath();
    c.arc(a.x, a.y, (selected ? 10 : 7)*d, 0, TAU);
    c.fill();
    c.stroke();
    if (f.extinguished) {
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(a.x - 6*d, a.y + 6*d);
      c.lineTo(a.x + 6*d, a.y - 6*d);
      c.stroke();
    }
  }
  if (template(f) || (field(f) && (selected || preview))) {
    const label = measurement(f, img, cells, feet);
    c.font = 'bold ' + 14*d + 'px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const w = c.measureText(label).width + 16*d;
    const ratio = boxRatio(f);
    const x = Math.max(w/2, Math.min(c.canvas.width - w/2, ratio ? a.x : b.x));
    const top = ratio ? a.y - r*ratio : b.y;
    const y = Math.max(13*d, Math.min(c.canvas.height - 13*d, top < 38*d ? top + 21*d : top - 21*d));
    c.fillStyle = '#071629eb';
    c.fillRect(x-w/2, y-12*d, w, 24*d);
    c.fillStyle = color;
    c.fillText(label, x, y);
  }
  c.restore();
}
