import { zoneDistance } from './pinZone';
import type { MapPin, MapToken } from './types';

export function ready(pin: MapPin) {
  const tr = pin.trigger;
  return !!tr && !tr.spent && !!(tr.destination || tr.sfx || (tr.scene && pin.sceneId));
}

// Use the resolved token views: a combatant may have changed sides or been hidden.
export function partyIds(tokens: MapToken[]) {
  return tokens.filter(t => !t.hidden && (t.side === 'party' || t.side === 'ally')).map(t => t.id);
}

// A drop counts only when the token centre crosses from outside to inside.
// Prefer the closest entered pin: overlapping zones must not race two scene changes.
export function enteredPin(pins: MapPin[], token: MapToken, end: Point, cells: number, aspect: number) {
  if (token.hidden || (token.side !== 'party' && token.side !== 'ally')) return;
  return triggerAtPoint(pins, end, cells, aspect, token);
}

type Point = { x: number; y: number };

export function triggerAtPoint(pins: MapPin[], end: Point, cells: number, aspect: number, start?: Point) {
  let nearest: MapPin | undefined;
  let best = Infinity;
  for (const pin of pins) {
    const trigger = pin.trigger;
    if (!trigger || !ready(pin)) continue;
    if (zoneDistance(trigger, pin, end, cells, aspect) > 1) continue;
    if (start && zoneDistance(trigger, pin, start, cells, aspect) <= 1) continue;
    const d = Math.hypot(pin.x - end.x, (pin.y - end.y) * aspect);
    if (d < best) {
      nearest = pin;
      best = d;
    }
  }
  return nearest;
}
