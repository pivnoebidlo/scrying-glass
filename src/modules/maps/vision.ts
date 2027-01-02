import { distance, lightSources, opacity, pixel, pixels, rayLimit, solid, type Feature, type Point, type Size, type Tactics } from './tactics';
import type { TokenView } from './tokens';

export function sightRange(value?: number | null, fallback = 6) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(60, Math.max(1, value)) : fallback;
}

export function darkRange(value?: number) {
  return value && Number.isFinite(value) ? Math.min(60, Math.max(0, value)) : 0;
}

export type Disc = { center: Point; radius: number };

// Use the same image-space geometry for the canvas mask and token movement checks.
export function visionPlan(config: Tactics, tokens: TokenView[], img: Size, cells: number, features: Feature[] = config.features ?? []) {
  const walls = features.filter(solid).map(w => pixels(w, img));
  const sources = lightSources(features, tokens, cells).map(source => {
    const { a, b } = pixels(source, img);
    return { center: a, radius: distance(a, b), color: source.color };
  });
  const night = config.night ? opacity(config.nightOpacity) : 0;
  const needsLight = !!(config.vision && config.requireLight && night);
  const normal: Disc[] = [], dark: Disc[] = [];
  const cell = img.w / cells;
  if (config.vision) for (const token of tokens) {
    if (token.hidden || token.side !== 'party') continue;
    const center = pixel(token, img);
    normal.push({ center, radius: sightRange(token.sightRange, sightRange(config.range)) * cell });
    const radius = darkRange(token.darkvision) * cell;
    if (night && radius) dark.push({ center, radius });
  }

  function reaches({ center, radius }: Disc, target: Point) {
    return distance(center, target) <= radius &&
      rayLimit(center, target.x - center.x, target.y - center.y, 1, walls) === 1;
  }
  function visible(point: Point) {
    if (!config.vision) return true;
    const target = pixel(point, img);
    return dark.some(d => reaches(d, target)) ||
      (normal.some(d => reaches(d, target)) && (!needsLight || sources.some(d => reaches(d, target))));
  }
  return { walls, sources, normal, dark, night, needsLight, visible };
}
