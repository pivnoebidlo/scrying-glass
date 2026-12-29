import { expect, it } from 'vitest';
import { vortexGeometry } from '../src/modules/maps/vortex';
import { weatherOf } from '../src/modules/maps/weather';
import { ambienceMix } from '../src/modules/music/ambienceMix';
import music from '../src/modules/music/main';
import maps from '../src/modules/maps/main';
import { run } from './helpers';

it('keeps the vortex fixed to the map through pan, zoom and canvas downsampling', () => {
  const weather = weatherOf({ kind: 'vortex', center: { x: 0.75, y: 0.25 } });
  const viewport = { left: 10, top: 50, width: 800, height: 600 };
  const map = { left: 10, top: 150, width: 800, height: 400 };
  const full = vortexGeometry({ map, viewport }, weather, 400, 300);
  expect(full).toMatchObject({ x: 300, y: 100 });
  const zoom = vortexGeometry({ viewport, map: { left: -790, top: 50, width: 1600, height: 800 } }, weather, 400, 300);
  expect(zoom).toEqual({ x: 200, y: 100, radius: full.radius * 2 });
});

it('bounds malformed centers and keeps the optional vortex sound tied to the displayed map', () => {
  expect(weatherOf({ kind: 'vortex' }).center).toEqual({ x: 0.5, y: 0.5 });
  expect(weatherOf({ kind: 'vortex', center: { x: -1, y: 9 } }).center).toEqual({ x: 0, y: 1 });
  const path = 'bridge.webm';
  const shown = run(maps, maps.initialState, 'show', { path });
  const changes = { kind: 'vortex', center: { x: 0.25, y: 0.7 }, sound: true };
  const sky = run(maps, shown, 'setWeather', { path, changes });
  const moved = run(maps, sky, 'setWeather', { path, changes: { strength: 1 } });
  expect(moved.maps[path]?.weather?.center).toEqual(changes.center);
  expect(moved.video).toBe(shown.video);
  expect(ambienceMix(music.initialState, moved).loops[0]?.path).toBe('sound:ambience/Ветер в трубе.m4a');
});

it('accepts only six-digit RGB colors and only on a vortex', () => {
  expect(weatherOf({ kind: 'vortex', color: '#09FcA0' }).color).toBe('#09fca0');
  for (const color of ['#fff', 'purple', '#00ff88aa', '#fffffg', '']) {
    expect(weatherOf({ kind: 'vortex', color }).color).toBeUndefined();
  }
  expect(weatherOf({ kind: 'leaves', color: '#ff00ff' }).color).toBeUndefined();
});

it('preserves independent portal colors and positions and shares one sound loop', () => {
  const path = 'bridge.webm';
  let s = run(maps, maps.initialState, 'show', { path });
  const first = { kind: 'vortex', sound: true, color: '#ff0011', strength: 0.5 };
  s = run(maps, s, 'setWeather', { path, changes: first });
  const center = { x: 0.37, y: 0.65 };
  s = run(maps, s, 'addPortal', { path, id: 'second', center });
  const edit = { path, kind: 'vortex', portalId: 'second', changes: { color: '#ffcc33', sound: true, strength: 1 } };
  s = run(maps, s, 'editWeather', edit);
  s = run(maps, s, 'addPortal', { path, id: 'second', center: { x: 0, y: 0 } });
  expect(s.maps[path]?.weather).toMatchObject(first);
  expect(s.maps[path]?.weather?.layers).toEqual([expect.objectContaining({ ...edit.changes, center })]);
  expect(ambienceMix(music.initialState, s).loops).toEqual([{ path: 'sound:ambience/Ветер в трубе.m4a', volume: 0.8 }]);
  s = run(maps, s, 'editWeather', { path, kind: 'vortex', portalId: 'primary' });
  expect(s.maps[path]?.weather).toMatchObject({ portalId: 'second', center, color: '#ffcc33' });
  s = run(maps, s, 'editWeather', { path, kind: 'vortex', portalId: 'second' });
  expect(s.maps[path]?.weather).toBeUndefined();
});

it('limits portal count while keeping other effects', () => {
  const layers = Array.from({ length: 20 }, (_, i) => weatherOf({ kind: 'vortex', portalId: String(i) }));
  const sky = weatherOf({ kind: 'embers', layers: [...layers, weatherOf({ kind: 'fireflies' })] });
  expect(sky.layers?.filter(e => e.kind === 'vortex')).toHaveLength(12);
  expect(sky.layers?.at(-1)?.kind).toBe('fireflies');
});
