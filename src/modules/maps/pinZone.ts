// For old pins the only dimension is the radius in grid cells.
export interface PinZone {
  shape?: 'circle' | 'square' | 'rectangle';
  radius: number;
  width?: number;
  height?: number;
}

type Point = { x: number; y: number };

export function zoneSize(zone: PinZone) {
  const box = zone.shape === 'square' || zone.shape === 'rectangle';
  const width = box ? zone.width ?? zone.radius * 2 : zone.radius * 2;
  const height = zone.shape === 'rectangle' ? zone.height ?? Math.max(1, Math.round(width / 2)) : width;
  return { box, width, height };
}

// Distance relative to the boundary. The same geometry drives playback, clicks and token drops.
export function zoneDistance(zone: PinZone, center: Point, point: Point, cells: number, aspect: number) {
  const { box, width, height } = zoneSize(zone);
  if (!(width > 0 && height > 0 && aspect > 0 && cells > 0) || !Number.isFinite(width + height)) return Infinity;
  const x = Math.abs(point.x - center.x) * cells * 2 / width;
  const y = Math.abs(point.y - center.y) * cells * aspect * 2 / height;
  const d = box ? Math.max(x, y) : Math.hypot(x, y);
  // A point exactly on a grid edge can round a few ulps outside.
  return Math.abs(d - 1) < 1e-10 ? 1 : d;
}
