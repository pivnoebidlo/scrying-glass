import type { Weather } from './weather';

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
export interface VortexFrame { map: Rect; viewport: Rect }

// The weather canvas can be downsampled or letterboxed independently on each screen.
export function vortexGeometry({ map, viewport }: VortexFrame, weather: Weather, width: number, height: number) {
  const { x, y } = weather.center ?? { x: 0.5, y: 0.5 };
  return {
    x: (map.left - viewport.left + map.width * x) * width / viewport.width,
    y: (map.top - viewport.top + map.height * y) * height / viewport.height,
    radius: Math.min(map.width, map.height) * (0.075 + 0.22 * weather.strength) * width / viewport.width,
  };
}

const tau = 2 * Math.PI;
const fract = (x: number) => x - Math.floor(x);

const original = {
  haze: ['#050321ff', '#11072cfa', '#451991ea', '#482088ad', '#21115e7a', '#28126600'],
  streams: ['#3be6ff', '#ae54ff', '#7b80ff'],
  sparks: ['#9cfcff', '#e5c4ff'],
  rim: '#9ddaff',
};

function palette(color?: string) {
  if (!color) return original;
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  // Preserve the dark core and bright rim even for white or black portals.
  const shade = (gain: number, light: number, alpha = 1) =>
    `rgba(${rgb.map(c => Math.round(c * gain + light)).join(',')},${alpha})`;
  return {
    haze: [shade(0.035, 2), shade(0.16, 2, 0.98), shade(0.59, 4, 0.92),
      shade(0.52, 4, 0.68), shade(0.35, 3, 0.48), shade(0.35, 3, 0)],
    streams: [shade(0.72, 70), shade(0.9, 15), color],
    sparks: [shade(0.28, 180), shade(0.48, 130)],
    rim: shade(0.45, 136),
  };
}

export function drawVortex(ctx: CanvasRenderingContext2D, weather: Weather, seconds: number, frame: VortexFrame) {
  if (!frame.viewport.width || !frame.viewport.height) return;
  const { width, height } = ctx.canvas;
  const { x, y, radius } = vortexGeometry(frame, weather, width, height);
  if (!radius || x < -radius || y < -radius || x > width + radius || y > height + radius) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(radius, radius);
  const t = seconds * tau / 8;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  const colors = palette(weather.color);
  const stops = [0, 0.14, 0.23, 0.46, 0.7, 1];
  colors.haze.forEach((color, i) => haze.addColorStop(stops[i]!, color));
  ctx.globalAlpha = 0.55 + 0.45 * weather.strength;
  ctx.fillStyle = haze;
  ctx.fillRect(-1, -1, 2, 2);

  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  // Braided streams bend into the core. Broad translucent trails surround each filament.
  for (let i = 0; i < 36; i++) {
    const branch = i % 3;
    const phase = i * 2.39996;
    const tip = 0.55 + 0.39 * fract(i * 0.618);
    const color = colors.streams[branch]!;
    ctx.beginPath();
    for (let j = 0; j <= 56; j++) {
      const u = j / 56;
      const r = 0.145 + (tip - 0.145) * u;
      const a = t + branch * tau / 3 - 5.3 * Math.log(1 + r * 2.5)
        + 0.25 * Math.sin(phase + r * 5 + t * 2) + 0.16 * Math.cos(phase + r * 11 - t);
      ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.045;
    ctx.lineWidth = 0.065;
    ctx.stroke();
    ctx.globalAlpha = 0.13 + 0.1 * Math.sin(t * 2 + phase);
    ctx.lineWidth = 0.004 + 0.007 * fract(i * 0.34);
    ctx.stroke();
  }

  // Orbiting sparks accelerate as they spiral inward.
  for (let i = 0; i < 210; i++) {
    const u = fract(i * 0.618034 - seconds * (1 + i % 3) / 8);
    const r = 0.14 + 0.85 * u;
    const a = i * 2.4 - 4.2 * Math.log(r) + t;
    const px = r * Math.cos(a), py = r * Math.sin(a);
    const size = 0.002 + 0.007 * fract(i * 0.217);
    ctx.globalAlpha = Math.sin(u * Math.PI) * (0.66 + 0.32 * Math.sin(t * 5 + i));
    ctx.fillStyle = colors.sparks[1 - i % 2]!;
    ctx.beginPath();
    ctx.arc(px, py, size, 0, tau);
    ctx.fill();
    if (i % 9 === 0) {
      ctx.fillRect(px - size * 4, py - 0.0015, size * 8, 0.003);
      ctx.fillRect(px - 0.0015, py - size * 4, 0.003, size * 8);
    }
  }

  const core = 0.14 + 0.015 * pulse;
  for (const [line, alpha] of [[0.11, 0.19], [0.048, 0.36], [0.013, 0.98]] as const) {
    ctx.beginPath();
    ctx.arc(0, 0, core, 0, tau);
    ctx.strokeStyle = colors.rim;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = line;
    ctx.stroke();
  }
  ctx.restore();
}
