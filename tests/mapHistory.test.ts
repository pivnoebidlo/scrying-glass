import { expect, it } from 'vitest';
import maps from '../src/modules/maps/main';
import { withHistoryStatus } from '../src/modules/maps/history';
import { run } from './helpers';

const path = 'tower.jpg';
const door = { kind: 'door', id: 'd', open: true, a: { x: .1, y: .1 }, b: { x: .2, y: .1 } };
const wall = { ...door, id: 'w', kind: 'wall' };

it('restores a removed door in place, keeping the later wall and preserving the player camera', () => {
  let s = run(maps, maps.initialState, 'tactics', { path, op: { add: door } });
  s = run(maps, s, 'tactics', { path, op: { add: wall } });
  s = run(maps, s, 'tactics', { path, op: { remove: door.id } });
  const view = { x: .1, y: .2, w: .5, h: .5 };
  s = run(maps, s, 'setView', { path, view });
  s = run(maps, s, 'undo', { path });
  expect(s.maps[path]?.tactics?.features).toEqual([door, wall]);
  expect(s.maps[path]?.view).toEqual(view);
  expect(withHistoryStatus(s).history?.[path]).toEqual({ undo: true, redo: true });
  expect(s.history).toBeUndefined();
  s = run(maps, s, 'redo', { path });
  expect(s.maps[path]?.tactics?.features).toEqual([wall]);
  expect(run(maps, s, 'redo', { path })).toBe(s);
});

it('keeps redo independent by map, ignores no-ops and branches on new edits', () => {
  let s = run(maps, maps.initialState, 'tactics', { path, op: { add: door } });
  s = run(maps, s, 'undo', { path });
  s = run(maps, s, 'resetFog', { path, base: 'hidden' });
  s = run(maps, s, 'tactics', { path: 'other.jpg', op: { add: wall } });
  s = run(maps, s, 'redo', { path });
  expect(s.maps[path]?.tactics?.features).toEqual([door]);
  s = run(maps, s, 'undo', { path });
  s = run(maps, s, 'resetFog', { path, base: 'revealed' });
  expect(run(maps, s, 'redo', { path })).toBe(s);
  expect(s.maps['other.jpg']?.tactics?.features).toEqual([wall]);
  expect(withHistoryStatus(JSON.parse(JSON.stringify(s))).history).toEqual({});
});

it('does not resurrect a token after travel or forget unrelated geometry', () => {
  const other = 'cellar.jpg';
  let s = run(maps, maps.initialState, 'show', { path });
  s = run(maps, s, 'tactics', { path, op: { add: wall } });
  s = run(maps, s, 'addPin', { path, pin: { id: 'a', trigger: { repeat: true, destination: { path: other, pinId: 'b' } } } });
  s = run(maps, s, 'addPin', { path: other, pin: { id: 'b', x: .5, y: .5 } });
  s = run(maps, s, 'addTokens', { path, tokens: [{ id: 'm', x: .4, y: .4, size: 1 }] });
  s = run(maps, s, 'updateToken', { path, id: 'm', changes: { x: .6 } });
  s = run(maps, s, 'teleport', { path, entrance: 'a', id: 'm' });
  expect(s.current).toBe(other);
  s = run(maps, s, 'undo', { path });
  expect(s.maps[path]?.tokens).toEqual([]);
  expect(s.maps[other]?.tokens).toHaveLength(1);
  expect(s.maps[path]?.tactics?.features).toEqual([wall]);
  s = run(maps, s, 'undo', { path });
  expect(s.maps[path]?.tactics).toBeUndefined();
});
