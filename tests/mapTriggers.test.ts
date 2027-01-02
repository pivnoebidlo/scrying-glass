import { expect, it } from 'vitest';
import { enteredPin, triggerAtPoint } from '../src/modules/maps/triggers';
import type { MapPin, MapToken } from '../src/modules/maps/types';

const trigger = { radius: 2, repeat: false, spent: false, scene: true, sfx: null };
const door: MapPin = { id: 'door', title: '', note: '', x: 0.5, y: 0.5, color: 'gold', shown: false, sceneId: 'pub', trigger };
const hero: MapToken = { id: 'hero', name: '', x: 0, y: 0, size: 1, side: 'party', portrait: null, hidden: false };
const enter = (token = hero, pins = [door], end = { x: 0.5, y: 0.5 }) => enteredPin(pins, token, end, 16, 0.5);

it('only a drop from outside to inside the circle counts, including the boundary', () => {
  expect(enter(hero, [door], { x: 0.5, y: 0.75 })).toBe(door);
  expect(enter(hero, [door], { x: 0.5, y: 0.76 })).toBeUndefined();
  expect(enter(hero, [door], { x: 1, y: 1 })).toBeUndefined();
  expect(enter({ ...hero, x: 0.55, y: 0.5 })).toBeUndefined();
  expect(enter({ ...hero, side: 'ally' })).toBe(door);
  for (const side of ['enemy', 'neutral'] as const) expect(enter({ ...hero, side })).toBeUndefined();
  expect(enter({ ...hero, hidden: true })).toBeUndefined();
});

it('ignores spent, unconfigured and manual pins and chooses the nearest action', () => {
  const manual = { ...door, trigger: undefined };
  const spent = { ...door, trigger: { ...trigger, spent: true } };
  const empty = { ...door, sceneId: null };
  expect(enter(hero, [manual, spent, empty])).toBeUndefined();
  const trap = { ...empty, id: 'trap', x: 0.55, trigger: { ...trigger, scene: false, repeat: true, sfx: 'sound:sfx/Гром.ogg' } };
  expect(enter(hero, [trap, door])).toBe(door);
  expect(enter(hero, [spent, trap])).toBe(trap);
});

it('a square includes its corners, while a legacy circle with the same diameter does not', () => {
  const box: MapPin = { ...door, trigger: { ...trigger, shape: 'square', width: 4 } };
  const corner = { x: .625, y: .75 };
  expect(enter(hero, [door], corner)).toBeUndefined();
  expect(enter(hero, [box], corner)).toBe(box);
  expect(triggerAtPoint([box], corner, 16, .5)).toBe(box);
  expect(enter({ ...hero, ...corner }, [box])).toBeUndefined();
});

it('a rectangular portal uses the same dimensions for manual clicks and entry on a wide map', () => {
  const portal: MapPin = { ...door, trigger: { ...trigger, shape: 'rectangle', width: 8, height: 1,
    scene: false, destination: { path: 'crypt', pinId: 'exit' } } };
  for (const point of [{ x: .75, y: .5625 }, { x: .26, y: .45 }]) {
    expect(enter(hero, [portal], point)).toBe(portal);
    expect(triggerAtPoint([portal], point, 16, .5)).toBe(portal);
  }
  expect(triggerAtPoint([portal], { x: .5, y: .563 }, 16, .5)).toBeUndefined();
  expect(enter(hero, [portal], { x: .751, y: .5 })).toBeUndefined();
  expect(enter({ ...hero, x: .5, y: .6 }, [portal])).toBe(portal);
});
