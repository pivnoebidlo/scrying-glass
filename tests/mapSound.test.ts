import { expect, it } from 'vitest';
import { ambienceMix } from '../src/modules/music/ambienceMix';
import music from '../src/modules/music/main';
import maps from '../src/modules/maps/main';
import type { MapPin, MapToken } from '../src/modules/maps/types';
import { run } from './helpers';

const path = 'A/maps/street.webm';
const file = 'sound:ambience/Таверна.m4a';
const sound = { path: file, aspect: 0.5, radius: 5, volume: 0.8 };
const inn: MapPin = { id: 'pub', title: '', note: '', x: 0.5, y: 0.5, color: 'gold', shown: false, sound };
const hero: MapToken = { id: 'hero', name: '', x: 0.5, y: 0.5, size: 1, side: 'party', portrait: null, hidden: false };
function street(tokens: MapToken[], pins = [inn]) {
  let s = run(maps, maps.initialState, 'show', { path });
  s = run(maps, s, 'setGrid', { path, grid: { on: false, cells: 20 } });
  for (const pin of pins) s = run(maps, s, 'addPin', { path, pin });
  return run(maps, s, 'addTokens', { path, tokens });
}
const m = music.initialState;
it('distance uses grid cells and accounts for aspect and live movement', () => {
  const s = street([hero]);
  const mix = (x: number, y: number) => ambienceMix(m, s, undefined, { path, id: hero.id, x, y }).loops;
  expect(mix(0.5, 0.5)).toEqual([{ path: file, volume: 0.8 }]);
  expect(mix(0.625, 0.5)).toEqual(mix(0.5, 0.75));
  expect(mix(0.5, 0.75)[0]?.volume).toBeCloseTo(0.4);
  expect(mix(0.75, 0.5)).toEqual([]);
  expect(ambienceMix(m, run(maps, s, 'clear')).loops).toEqual([]);
  expect(ambienceMix(run(music, m, 'toggleAmbience'), s).playing).toBe(false);
});
it('only nearby visible heroes and allies listen, identical loops never stack', () => {
  const others: MapToken[] = [{ ...hero, hidden: true }, { ...hero, id: 'b', side: 'enemy' }, { ...hero, id: 'c', side: 'neutral' }];
  expect(ambienceMix(m, street(others)).loops).toEqual([]);
  const s = street([...others, { ...hero, id: 'a', side: 'ally', x: 0.625 }], [inn, { ...inn, id: 'second', x: 0.4 }]);
  expect(ambienceMix(m, s).loops).toEqual([{ path: file, volume: 0.4 }]);
  const own = { ...m, ambience: [{ path: file, volume: 0.1 }] };
  expect(ambienceMix(own, s).loops).toBe(own.ambience);
});

it('a rectangular sound fades along each axis and stops at the walls', () => {
  const box: MapPin = { ...inn, sound: { ...sound, shape: 'rectangle', width: 8, height: 2 } };
  const s = street([hero], [box]);
  const gain = (x: number, y: number) => ambienceMix(m, s, undefined, { path, id: hero.id, x, y }).loops[0]?.volume ?? 0;
  expect(gain(.5, .5)).toBe(.8);
  expect(gain(.6, .5)).toBeCloseTo(.4);
  expect(gain(.5, .55)).toBeCloseTo(.4);
  expect(gain(.6, .55)).toBeCloseTo(.4);
  expect(gain(.5, .6)).toBe(0);
  expect(gain(.7, .5)).toBe(0);
  expect(gain(.5, .61)).toBe(0);
});
