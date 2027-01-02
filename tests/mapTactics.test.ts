import { describe, expect, it } from 'vitest';
import maps from '../src/modules/maps/main';
import { lightingInBox, lightSources, defaultTorch, rectangleArea, boxRatio, darkness, fieldAt, squareArea, cloudColor, editTactics, hit, lengthInCells, rayLimit, sight, solid, tokenMotion, type Feature } from '../src/modules/maps/tactics';
import { snap, type TokenView } from '../src/modules/maps/tokens';
import { run } from './helpers';

const img = { w: 1600, h: 800 };
const door: Feature = { id: 'd', kind: 'door', a: { x: .5, y: .4 }, b: { x: .5, y: .6 } };
const wall: Feature = { ...door, id: 'w', kind: 'wall', a: { x: .5, y: 0 }, b: door.a };
const start = { x: .25, y: .5 };
const token: TokenView = { ...start, id: 'p', side: 'party', turn: false, down: false, wound: 0,
  size: 1, hidden: false, name: 'Руна', portrait: null };

describe('map tactics', () => {
  it('moves an open diagonal door as a rigid segment and leaves neighbouring walls in place', () => {
    const diagonal = { ...door, open: true, b: { x: .3, y: .65 } };
    const state = { features: [wall, diagonal] };
    const result = editTactics(state, { moveSelection: [door.id], delta: { x: -.7, y: .8 } });
    const moved = result.features![1]!;
    expect(result.features![0]).toBe(wall);
    expect(moved.open).toBe(true);
    expect(moved.b).toEqual({ x: 0, y: 1 });
    expect(moved.a.x).toBeCloseTo(.2);
    expect(moved.a.y).toBeCloseTo(.75);
    expect(editTactics(state, { moveSelection: ['missing'], delta: start })).toEqual(state);
    expect(editTactics(state, { moveSelection: [door.id], delta: { x: NaN, y: 0 } })).toEqual(state);
  });

  it('selects complete segments and light centers in either drag direction', () => {
    const lamp: Feature = { ...door, id: 'l', kind: 'light', b: { x: .95, y: .4 } };
    const items = [wall, door, lamp, { ...door, id: 'c', kind: 'circle' as const }];
    const a = { x: .4, y: .3 }, b = { x: .6, y: .7 };
    expect(lightingInBox(items, a, b)).toEqual(['d', 'l']);
    expect(lightingInBox(items, b, a)).toEqual(['d', 'l']);
  });

  it('moves shared joints together, preserves lamp radius and undoes each group action in one step', () => {
    const path = 'tower.jpg';
    const lamp: Feature = { ...door, id: 'l', kind: 'light', b: { x: .95, y: .4 } };
    const circle: Feature = { ...door, id: 'c', kind: 'circle' };
    const items = [wall, door, lamp, circle];
    const ids = items.map(f => f.id);
    let s = maps.initialState;
    for (const add of items) s = run(maps, s, 'tactics', { path, op: { add } });
    s = run(maps, s, 'tactics', { path, op: { moveSelection: ids, delta: { x: .3, y: -.3 } } });
    const moved = s.maps[path]!.tactics!.features!;
    expect(moved[0]!.b).toEqual({ x: .8, y: .4 });
    expect(moved[1]!.a).toEqual(moved[0]!.b);
    expect(moved[2]!.b.x).toBeCloseTo(1.25);
    expect(moved[3]).toEqual(circle);
    s = run(maps, s, 'tactics', { path, op: { removeSelection: ids } });
    expect(s.maps[path]!.tactics!.features).toEqual([circle]);
    s = run(maps, s, 'undo', { path });
    expect(s.maps[path]!.tactics!.features).toEqual(moved);
    s = run(maps, s, 'undo', { path });
    expect(s.maps[path]!.tactics!.features).toEqual(items);
  });

  it('moves torchlight with the animated token and keeps its radius in grid cells', () => {
    const hero = { ...token, torch: { ...defaultTorch, lit: true, color: '#6633cc' } };
    const midway = tokenMotion([hero], [{ ...hero, x: .75 }])!(.5);
    const [light] = lightSources([], midway, 20);
    expect(light!.a).toEqual({ x: .5, y: .5 });
    expect(light!.color).toBe('#6633cc');
    expect(lengthInCells(light!, img, 20)).toBeCloseTo(6);
    expect(lightSources([], [token, { ...hero, hidden: true }, { ...hero, torch: defaultTorch }], 20)).toEqual([]);
  });

  it('keeps the light size and color when moved, extinguished and relit', () => {
    const lamp: Feature = { ...door, kind: 'light', id: 'lamp', color: '#abc123' };
    const moved = editTactics({ features: [wall, lamp] }, { moveField: lamp.id, center: { x: .99, y: .99 } });
    const off = editTactics(moved, { toggleLight: lamp.id });
    expect(lightSources(off.features!, [], 20)).toEqual([]);
    const on = editTactics(off, { toggleLight: lamp.id });
    const [light] = lightSources(on.features!, [], 20);
    expect(light!.color).toBe(lamp.color);
    expect(light!.a).toEqual({ x: .99, y: .99 });
    expect(lengthInCells(light!, img, 20)).toBeCloseTo(lengthInCells(lamp, img, 20));
    expect(on.features![0]).toBe(wall);
  });

  it('limits night opacity and uses the legacy default for invalid input', () => {
    for (const [value, expected] of [[-1, 0], [50, 50], [125, 100], [NaN, 83]]) {
      expect(editTactics({}, { settings: { nightOpacity: value } }).nightOpacity).toBe(expected);
    }
  });

  it('moves a black area without resizing it or changing other features', () => {
    const cloud: Feature = { id: 's', kind: 'poison', color: '#000000', ...squareArea(start, 3, 20) };
    const next = editTactics({ features: [wall, cloud] }, { moveField: 's', center: { x: .99, y: .4 } });
    const moved = next.features![1]!;
    expect(next.features![0]).toBe(wall);
    expect(moved.a.x).toBe(.99);
    expect(darkness(moved)).toBe(true);
    expect(lengthInCells(moved, img, 20) * 2).toBeCloseTo(3);
    expect(cloud.a).toEqual(start);
    expect(fieldAt([cloud], { x: .3, y: .6 }, img, 5)).toBe(cloud);
    expect(fieldAt([cloud], { x: .3, y: .6 }, img, 5, true)).toBeUndefined();
    expect(fieldAt([cloud, { ...cloud, a: { x: .27, y: .5 } }], start, img, 5)).toBe(cloud);
  });

  it('snaps a 6 × 1 barrier independently on each axis and preserves its area on move', () => {
    const grid = { on: true, cells: 20, ox: .25, oy: .5 };
    const a = snap(.32, .42, 6, grid, img, 1);
    expect(a.x * 20).toBeCloseTo(6.25);
    expect(a.y * 10).toBeCloseTo(4);
    const barrier: Feature = { id: 'm', kind: 'magic', ...rectangleArea(a, 6, 1, 20) };
    const next = editTactics(editTactics({}, { add: barrier }), { moveField: 'm', center: start });
    const moved = next.features![0]!;
    expect(boxRatio(moved)).toBeCloseTo(1 / 6);
    expect(lengthInCells(moved, img, 20) * 2).toBeCloseTo(6);
    expect(fieldAt([moved], { x: .399, y: .549 }, img, 0)).toBe(moved);
    expect(fieldAt([moved], { x: .399, y: .56 }, img, 0)).toBeUndefined();
    expect(hit([moved], { x: .3, y: .55 }, img, 1)).toBe(moved);
    expect(editTactics({}, { add: { ...barrier, heightRatio: -1 } })).toEqual({});
  });

  it('places a three-cell square and hits its corner on a wide map', () => {
    const area: Feature = { id: 's', kind: 'poison', ...squareArea({ x: .9, y: .5 }, 3, 20) };
    expect(lengthInCells(area, img, 20) * 2).toBeCloseTo(3);
    expect(editTactics({}, { add: area }).features).toEqual([area]);
    const corner = { x: .975, y: .65 };
    expect(hit([area], corner, img, 3)).toEqual(area);
    expect(hit([{ ...area, square: false }], corner, img, 3)).toBeUndefined();
  });
  it('keeps legacy clouds green and recolours only the chosen cloud', () => {
    const cloud: Feature = { ...door, kind: 'poison', id: 'mist' };
    const features = [cloud, { ...cloud, id: 'blue', color: '#0044ff' }, door];
    const next = editTactics({ features }, { recolorCloud: 'mist', color: '#000000' });
    expect(cloudColor(cloud.color)).toBe('#88df36');
    expect(cloudColor('invalid')).toBe('#88df36');
    expect(next.features?.map(f => f.color)).toEqual(['#000000', '#0044ff', undefined]);
  });
  it('uses the grid scale along both axes of a widescreen map', () => {
    expect(lengthInCells({ a: { x: 0, y: 0 }, b: { x: .15, y: .4 } }, img, 20)).toBeCloseTo(5);
  });
  it('opens only the doorway, keeping the adjoining wall and the previous state intact', () => {
    const features = [wall, door];
    const opened = editTactics({ features }, { toggle: door.id }).features!;
    expect(rayLimit(start, 1, 0, 1, features.filter(solid))).toBe(.25);
    expect(rayLimit(start, 1, 0, 1, opened.filter(solid))).toBe(1);
    expect(rayLimit(start, 1, -1, 1, opened.filter(solid))).toBe(.25);
    expect(hit(features, door.a, img, 4, true)).toEqual(door);
    expect(hit(features, start, img, 4)).toBeUndefined();
  });
  it('casts around a short wall but never through its middle', () => {
    const shape = sight(start, .5, [door]);
    expect(shape.some(p => p.x > .5)).toBe(true);
    expect(shape.filter(p => p.y > .401 && p.y < .599).every(p => p.x <= .500001)).toBe(true);
  });
  it('does not animate a spawn, a hidden token or a move through a closed door', () => {
    const goal = { ...token, x: .75 };
    expect(tokenMotion([], [goal])).toBeNull();
    expect(tokenMotion([{ ...token, hidden: true }], [goal])).toBeNull();
    expect(tokenMotion([token], [goal], [], p => p.x < .5)).toBeNull();
    expect(tokenMotion([token], [goal], [], p => p.x > .5)).toBeNull();
    expect(tokenMotion([token], [goal], [door])).toBeNull();
    const move = tokenMotion([token], [goal], [{ ...door, open: true }])!;
    expect(move(.5)[0]?.x).toBe(.5);
    expect(move(1)).toEqual([goal]);
  });
  it('clears only templates and rejects invalid points', () => {
    const config = { features: [wall, { ...door, kind: 'cone', id: 'c' } as Feature, door] };
    const next = editTactics(config, 'clearTemplates');
    expect(next.features).toEqual([wall, door]);
    expect(editTactics(next, 'undo').features).toEqual([wall]);
    expect(editTactics(next, { add: { ...door, id: 'x', a: { x: NaN, y: 0 } } })).toBe(next);
  });
  it('temporarily hides exploration and resets only the selected map, keeping fog and sight', () => {
    const path = 'A/maps/bridge.webm', other = 'A/maps/forest.png';
    const base = run(maps, maps.initialState, 'show', { path });
    const party = run(maps, base, 'tactics', { path, op: { settings: { vision: true, range: 8 } } });
    const both = run(maps, party, 'tactics', { path: other, op: { memory: 'enable', id: 'forest' } });
    const on = run(maps, both, 'tactics', { path, op: { memory: 'enable', id: 'bridge' } });
    const off = run(maps, on, 'tactics', { path, op: { memory: 'disable', id: 'ignored' } });
    expect(off.maps[path]?.tactics).toMatchObject({ remember: false, memoryId: 'bridge' });
    const again = run(maps, off, 'tactics', { path, op: { memory: 'enable', id: 'unused' } });
    expect(again).toEqual(on);
    const reset = run(maps, again, 'tactics', { path, op: { memory: 'reset', id: 'new' } });
    expect(reset.maps[path]?.tactics).toEqual({ vision: true, range: 8, remember: true, memoryId: 'new' });
    expect(reset.maps[path]?.fog).toEqual(base.maps[path]?.fog);
    expect(reset.maps[other]).toEqual(both.maps[other]);
    expect(reset.video).toEqual(base.video);
  });

  it('preserves playback and manual fog and isolates maps', () => {
    const path = 'adv/maps/bridge.webm';
    const before = run(maps, maps.initialState, 'show', { path });
    const after = run(maps, before, 'tactics', { path, op: { add: door } });
    expect(after.video).toBeDefined();
    expect(after.video).toEqual(before.video);
    expect(after.maps[path]?.fog).toEqual(before.maps[path]?.fog);
    expect(after.maps[path]?.tactics?.features).toEqual([door]);
    const other = run(maps, after, 'show', { path: 'other.png' });
    expect(other.maps['other.png']?.tactics).toBeUndefined();
  });
});
