import { boxRatio, cloudColor, darkness, type Feature } from './tactics';
import { drawVortex, type VortexFrame } from './vortex';
import type { WeatherEffect } from './weather';

// Fixed seeds and a common wall clock keep the sky in phase across displays.
function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const wrap = (n: number) => n - Math.floor(n);
const smooth = (n: number) => n * n * (3 - 2 * n);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Periodic value noise. Generate a small seamless tile once, then drift two
// translucent layers past each other instead of computing noise every frame.
function cloudTile(red = 218, green = 231, blue = 236) {
  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const ctx = tile.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  const random = randomSource(201);
  const field = new Float32Array(size * size);
  for (let cells = 4; cells <= 64; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number) => grid[(y % cells) * cells + x % cells]!;
    for (let i = 0; i < field.length; i++) {
      const u = (i % size) * cells / size;
      const v = Math.floor(i / size) * cells / size;
      const x = Math.floor(u), y = Math.floor(v), fx = smooth(u - x);
      const top = lerp(at(x, y), at(x + 1, y), fx);
      const bottom = lerp(at(x, y + 1), at(x + 1, y + 1), fx);
      field[i] = field[i]! + (lerp(top, bottom, smooth(v - y)) - 0.5) * (4 / cells) ** 0.75;
    }
  }
  for (let i = 0; i < field.length; i++) {
    image.data.set([red, green, blue, 108 + field[i]! * 285], i * 4);
  }
  ctx.putImageData(image, 0, 0);
  return tile;
}

let clouds: HTMLCanvasElement | undefined;
const random = randomSource(92);
const particles = Array.from({ length: 1700 }, () => ({
  x: random(), y: random(), depth: random(), speed: 0.75 + random() * 0.5, phase: random() * 6.28,
}));

let dust: HTMLCanvasElement | undefined;

function drawSand(ctx: CanvasRenderingContext2D, { strength, wind }: WeatherEffect, time: number) {
  const { width: w, height: h } = ctx.canvas;
  const scale = Math.min(w, h) / 800;
  dust ??= cloudTile(225, 159, 78);
  // Long bands of dust pass at different speeds, with grains riding the gusts.
  const drift = time + 0.21 * Math.sin(time * 2.3);
  for (const depth of [0.65, 1.15]) {
    const width = Math.ceil(w * (1 + depth)), height = Math.ceil(h * (0.4 + depth));
    const dx = Math.floor(wrap(drift * wind * 0.24 * depth + depth) * width);
    const dy = Math.floor(wrap(time * 0.024 * depth) * height);
    ctx.globalAlpha = strength * 0.64;
    for (const x of [dx - width, dx]) for (const y of [dy - height, dy]) {
      ctx.drawImage(dust, x, y, width, height);
    }
  }
  ctx.lineCap = 'round';
  for (let layer = 0; layer < 3; layer++) {
    const depth = 0.45 + layer * 0.38;
    ctx.globalAlpha = 0.35 + depth * 0.22;
    ctx.strokeStyle = ['#71380d', '#ffd684', '#fff0bd'][layer]!;
    ctx.lineWidth = Math.max(0.7, depth * 1.65 * scale);
    ctx.beginPath();
    for (let i = layer; i < Math.round(strength * particles.length); i += 3) {
      const p = particles[i]!;
      const gust = Math.sin(time * 3 * p.speed + p.phase);
      const x = wrap(p.x + drift * p.speed * depth * wind * 0.85 + gust * 0.012) * (w + 48) - 24;
      const y = wrap(p.y + 0.026 * gust + time * p.speed * 0.037) * (h + 8) - 4;
      ctx.moveTo(x, y);
      ctx.lineTo(x + scale * wind * (2 + 13 * p.depth ** 4), y + scale * (1 + gust));
    }
    ctx.stroke();
  }
}

const foliage = ['#f4af24', '#da5424', '#c33915', '#ffa132', '#ffdb69', '#ac681d'];
let leaf: Path2D | undefined;
function drawLeaves(ctx: CanvasRenderingContext2D, { strength, wind }: WeatherEffect, time: number) {
  const { width: w, height: h } = ctx.canvas;
  const scale = Math.min(w, h) / 800;
  leaf ??= new Path2D('M -1 0 Q -.65 -.8 .08 -.56 L .02 -.76 Q .56 -.54 1 0 Q .38 .7 -.14 .55 L -.06 .42 Q -.65 .59 -1 0');
  for (let i = 0; i < Math.round(strength * 145); i++) {
    const p = particles[i]!;
    const fall = time * p.speed * (0.055 + p.depth * 0.09);
    const angle = p.phase + fall * 21;
    const x = wrap(p.x + wind * fall * 2.3 * h / w + Math.sin(angle) * 0.036) * (w + 48) - 24;
    const y = wrap(p.y + fall + Math.sin(angle * 2) * 0.013) * (h + 48) - 24;
    const size = scale * (4 + 10 * p.depth);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(p.phase + angle * (i % 2 ? 0.54 : -0.47) + Math.sin(angle));
    ctx.scale(size, size * (0.12 + 0.88 * Math.abs(Math.cos(angle * 1.5))));
    ctx.globalAlpha = 0.62 + 0.38 * p.depth;
    ctx.fillStyle = foliage[i % foliage.length]!;
    ctx.fill(leaf);
    ctx.fillStyle = '#75280a';
    ctx.fillRect(-1.32, -0.05, 2, 0.1);
    ctx.restore();
  }
}

// Reuse two small glow sprites instead of allocating a gradient for every particle.
function glow(inner: string, outer: string) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const g = tile.getContext('2d')!;
  const halo = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  halo.addColorStop(0, '#fffddd');
  halo.addColorStop(0.09, inner);
  halo.addColorStop(0.2, outer + '95');
  halo.addColorStop(0.52, outer + '30');
  halo.addColorStop(1, outer + '00');
  g.fillStyle = halo;
  g.fillRect(0, 0, 64, 64);
  return tile;
}

let emberGlow: HTMLCanvasElement | undefined;
let bugGlow: HTMLCanvasElement | undefined;
function drawLights(ctx: CanvasRenderingContext2D, { kind, strength, wind }: WeatherEffect, time: number) {
  const { width: w, height: h } = ctx.canvas;
  const scale = Math.min(w, h) / 800;
  const sparks = kind === 'embers';
  const sprite = sparks ? (emberGlow ??= glow('#ffe25d', '#ff4504')) : (bugGlow ??= glow('#f0ff98', '#99ff28'));
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ff992b';
  for (let i = 0; i < Math.round(strength * (sparks ? 270 : 95)); i++) {
    const p = particles[i + (sparks ? 480 : 800)]!;
    const t = time * p.speed;
    const phase = t * (sparks ? 3 : 1.4) + p.phase;
    const lift = t * (0.12 + p.depth * 0.14);
    const x = wrap(p.x + (sparks ? lift : t * 0.04) * wind * h / w + Math.sin(phase) * 0.021) * (w + 64) - 32;
    const y = sparks ? wrap(p.y - lift) : wrap(p.y + Math.cos(phase * 0.71) * 0.046 + Math.sin(phase * 2) * 0.009);
    const r = (sparks ? 5 : 10) * (0.65 + p.depth * 1.8) * scale;
    const pulse = 0.5 + 0.5 * Math.sin(phase * 1.85);
    ctx.globalAlpha = sparks ? Math.sin(Math.PI * y) * (0.55 + pulse * 0.45) : 0.06 + 0.94 * pulse ** 2;
    ctx.drawImage(sprite, x - r, y * h - r, r * 2, r * 2);
    if (sparks) {
      ctx.lineWidth = Math.max(0.7, r * 0.15);
      ctx.beginPath();
      ctx.moveTo(x, y * h);
      ctx.lineTo(x - r * (wind * 0.5 + 0.2 * Math.cos(phase)), y * h + r * 0.54);
      ctx.stroke();
    }
  }
}

// One broad pulse at irregular intervals. No rapid sequences of flashes.
export function lightning(seconds: number) {
  const t = wrap(seconds / 37) * 37;
  const age = Math.min(...[4, 15, 23, 30].map(at => Math.abs(t - at)));
  return Math.exp(-age * age * 18);
}

export function paintWeather(ctx: CanvasRenderingContext2D, effects: WeatherEffect[], seconds: number, frame?: VortexFrame) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  // Tint once so several effects together don't obscure the map.
  ctx.save();
  let opacity = 0;
  for (const { kind, strength } of effects) {
    const alpha = strength * (kind === 'fireflies' ? 0.45 : kind === 'storm' ? 0.46 : kind === 'snow' ? 0.17
      : kind === 'sandstorm' ? 0.32 : kind === 'leaves' ? 0.08 : 0.22);
    if (alpha > opacity) {
      opacity = alpha;
      ctx.fillStyle = kind === 'embers' ? '#400b05' : kind === 'sandstorm' ? '#b96717' : kind === 'leaves' ? '#ffae45'
        : kind === 'snow' ? '#9ebddb' : '#102740';
    }
  }
  ctx.globalAlpha = opacity;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
  for (const effect of effects) {
    if (effect.strength) paintEffect(ctx, effect, seconds, frame);
  }
}

function paintEffect(ctx: CanvasRenderingContext2D, weather: WeatherEffect, seconds: number, frame?: VortexFrame) {
  const { width: w, height: h } = ctx.canvas;
  const { kind, strength, wind } = weather;
  const scale = Math.min(w, h) / 800;
  const snow = kind === 'snow', storm = kind === 'storm';
  ctx.save();
  if (kind === 'embers' || kind === 'fireflies') drawLights(ctx, weather, seconds);
  if (kind === 'sandstorm') drawSand(ctx, weather, seconds);
  if (kind === 'leaves') drawLeaves(ctx, weather, seconds);
  if (kind === 'mist') {
    clouds ??= cloudTile();
    ctx.globalAlpha = strength * 0.76;
    for (const layer of [1, 1.65]) {
      const size = Math.max(w, h) * layer;
      const dx = wrap(seconds * wind * 0.035 * layer + layer) * size;
      const dy = wrap(seconds * 0.009 / layer + layer) * size;
      for (const x of [dx - size, dx]) for (const y of [dy - size, dy]) {
        ctx.drawImage(clouds, Math.floor(x), Math.floor(y), Math.ceil(size), Math.ceil(size));
      }
    }
  }

  if (kind === 'vortex' && frame) drawVortex(ctx, weather, seconds, frame);
  if (kind === 'rain' || snow || storm) {
    const count = Math.round(strength * (snow ? 720 : storm ? 1700 : 1100));
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#c9e6ff';
    ctx.fillStyle = '#f6fbff';
    // Three depths give nearby flakes more weight and faster motion.
    for (let layer = 0; layer < 3; layer++) {
      const depth = 0.55 + layer * 0.32;
      ctx.globalAlpha = (snow ? 0.78 : 0.42) * depth;
      ctx.lineWidth = Math.max(0.65, 1.25 * scale * depth);
      ctx.beginPath();
      for (let i = layer; i < count; i += 3) {
        const p = particles[i]!;
        const fall = seconds * p.speed * depth * (snow ? 0.085 : storm ? 1.35 : 1);
        const sway = snow ? Math.sin(seconds * p.speed + p.phase) * 0.015 : 0;
        const x = wrap(p.x + fall * wind * (snow ? 1.5 : 0.7) * h / w + sway) * (w + 64) - 32;
        const y = wrap(p.y + fall) * (h + 64) - 32;
        if (snow) {
          const r = (1.3 + p.depth * 2) * depth * scale;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, Math.PI * 2);
        } else {
          const length = (9 + 12 * p.depth) * scale * depth * (storm ? 1.45 : 1);
          ctx.moveTo(x, y);
          ctx.lineTo(x + length * wind * 0.7, y + length);
        }
      }
      if (snow) ctx.fill();
      else ctx.stroke();
    }
  }
  if (storm) {
    ctx.fillStyle = '#ecf4ff';
    ctx.globalAlpha = lightning(seconds) * 0.48 * strength;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

let smoke: HTMLCanvasElement | undefined;

// Drift two seamless clouds through a third shadow layer. Only the smoke
// changes opacity. The floor underneath is solid, even at the boundary.
function paintDarkness(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
  box: boolean, seconds: number) {
  smoke ??= cloudTile(101, 90, 144);
  ctx.save();
  ctx.beginPath();
  if (box) ctx.rect(x-rx, y-ry, 2*rx, 2*ry);
  else ctx.arc(x, y, rx, 0, Math.PI*2);
  ctx.clip();
  ctx.fillStyle = '#020209';
  ctx.fillRect(x-rx, y-ry, 2*rx, 2*ry);
  const size = Math.sqrt(rx * ry);
  const pattern = ctx.createPattern(smoke, 'repeat')!;
  for (let i = 0; i < 3; i++) {
    const speed = i === 1 ? -.075 : .048;
    const scale = size * [2.4, 1.4, 1.9][i]! / smoke.width;
    pattern.setTransform(new DOMMatrix()
      .translate(x, y)
      .rotate(Math.sin(seconds * .36 + i) * 17 + 103 * i)
      .scale(scale)
      .translate(wrap(seconds * speed) * 256, -wrap(seconds * (.06 + .02*i)) * 256));
    ctx.globalAlpha = i === 0 ? .55 : i === 1 ? .35 : .95;
    if (i === 2) ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = pattern;
    ctx.fillRect(x-rx, y-ry, 2*rx, 2*ry);
  }
  ctx.restore();
}

function barrier(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, seconds: number) {
  const d = Math.max(1, Math.min(5, Math.min(rx, ry) * .075));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x-rx, y-ry, rx*2, ry*2);
  ctx.clip();
  ctx.strokeStyle = '#e5ccff';
  ctx.shadowColor = '#ab50ff';
  ctx.shadowBlur = d*4;
  ctx.lineWidth = d;
  ctx.strokeRect(x-rx+d, y-ry+d, 2*(rx-d), 2*(ry-d));
  ctx.setLineDash([6*d, 3*d]);
  ctx.lineDashOffset = -seconds * 12*d;
  ctx.strokeRect(x-rx+3*d, y-ry+3*d, 2*(rx-3*d), 2*(ry-3*d));
  ctx.restore();
}

// A small animated texture per effect type, placed in map coordinates and shared by all zones of that type.
const textures = new Map<string, HTMLCanvasElement>();
export function paintFields(ctx: CanvasRenderingContext2D, features: Feature[], seconds: number, frame: VortexFrame) {
  const { map, viewport } = frame;
  if (!viewport.width || !viewport.height) return;
  const sx = ctx.canvas.width / viewport.width, sy = ctx.canvas.height / viewport.height;
  // Keep only one tile per kind even when the colour picker produces many distinct hues.
  const drawn = new Map<string, string>();
  // Darkness always occludes other fields regardless of placement order.
  for (const f of [...features.filter(f => !darkness(f)), ...features.filter(darkness)]) {
    const { kind, a, b, color: custom } = f;
    const ratio = boxRatio(f);
    const box = ratio > 0;
    if (kind !== 'fire' && kind !== 'poison' && kind !== 'magic') continue;
    const x = (map.left - viewport.left + map.width * a.x) * sx;
    const y = (map.top - viewport.top + map.height * a.y) * sy;
    const r = Math.hypot((b.x - a.x) * map.width, (b.y - a.y) * map.height) * sx;
    const ry = r * (ratio || 1);
    if (!(r > 0 && ry > 0) || x+r < 0 || y+ry < 0 || x-r > ctx.canvas.width || y-ry > ctx.canvas.height) continue;
    if (darkness(f)) {
      // Stable phase across screens and while dragging, distinct for adjacent clouds.
      let phase = 0;
      for (const ch of f.id) phase = (phase * 31 + ch.charCodeAt(0)) % 997;
      paintDarkness(ctx, x, y, r, ry, box, seconds + phase * 1.73);
      continue;
    }
    let tile = textures.get(kind);
    if (!tile) {
      tile = document.createElement('canvas');
      tile.width = tile.height = 512;
      textures.set(kind, tile);
    }
    const color = kind === 'poison' ? cloudColor(custom) : kind === 'fire' ? '#ff4a08' : '#812bff';
    const style = box ? 'box' + color : color;
    if (drawn.get(kind) !== style) {
      drawn.set(kind, style);
      const g = tile.getContext('2d')!;
      const effect = kind === 'poison' ? 'mist' : kind === 'fire' ? 'embers' : 'fireflies';
      paintWeather(g, [{ kind: effect, wind: .58, strength: .92, mist: false }], seconds);
      g.save();
      if (kind === 'poison') {
        // Tint the animated alpha mask itself so dark colours don't pick up grey mist.
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = color;
        g.fillRect(0, 0, 512, 512);
      }
      const tint = g.createRadialGradient(256, 256, 0, 256, 256, 256);
      tint.addColorStop(0, color + 'be');
      tint.addColorStop(.7, color+'76');
      tint.addColorStop(1, color+'10');
      g.globalCompositeOperation = kind === 'poison' ? 'source-over' : 'overlay';
      if (box) {
        g.fillStyle = color + '88';
        g.fillRect(0, 0, 512, 512);
      }
      g.fillStyle = tint;
      g.fillRect(0, 0, 512, 512);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = .58 + Math.sin(seconds*3)*.07;
      g.fillRect(0, 0, 512, 512);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'destination-in';
      if (kind === 'fire') {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 80; i++) {
          const phase = (seconds * (1.1 + (i % 7) * .09) + i * .618) % 1;
          const x = 256 + Math.sin(i * 83) * 142 + Math.sin(seconds * 6 + i) * phase * 25;
          const y = 320 + Math.cos(i * 29) * 75 - phase * 165;
          const r = 30 * (1 - phase);
          g.globalAlpha = .85 * (1 - phase);
          g.fillStyle = i % 3 ? '#ff5906' : '#ffba28';
          g.beginPath();
          g.ellipse(x, y, r * .6, r * 1.5, Math.sin(i + seconds * 5) * .3, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }
      if (kind === 'magic' && !box) {
        g.save();
        g.globalCompositeOperation = 'source-over';
        g.translate(256, 256);
        g.rotate(seconds * .32);
        g.strokeStyle = '#eddcff';
        g.shadowColor = '#a664ff';
        g.shadowBlur = 12;
        g.lineWidth = 5;
        g.beginPath();
        g.arc(0, 0, 195, 0, 2*Math.PI);
        g.stroke();
        g.setLineDash([32, 17]);
        g.beginPath();
        g.arc(0, 0, 211 + Math.sin(seconds*3)*4, 0, 2*Math.PI);
        g.stroke();
        g.restore();
      }
      if (!box) {
        const edge = g.createRadialGradient(256, 256, 160, 256, 256, 256);
        edge.addColorStop(0, '#000');
        edge.addColorStop(1, '#0000');
        g.fillStyle = edge;
        g.fillRect(0, 0, 512, 512);
      }
      g.restore();
    }
    ctx.drawImage(tile, x-r, y-ry, 2*r, 2*ry);
    if (box && kind === 'magic') barrier(ctx, x, y, r, ry, seconds);
  }
}
