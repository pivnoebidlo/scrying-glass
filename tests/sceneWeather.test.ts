import { expect, it, vi } from 'vitest';
import maps from '../src/modules/maps/main';
import { activate, capture, describe } from '../src/modules/scenes/apply';
import type { Scene } from '../src/modules/scenes/types';
import type { AppState } from '../src/shared/types';
import { run, tree } from './helpers';

const { dispatch } = vi.hoisted(() => ({ dispatch: vi.fn() }));
vi.mock('../src/renderer/lib/store.svelte', () => ({ dispatch }));
vi.mock('../src/renderer/lib/i18n.svelte', () => ({ t: (key: string) => key }));

it.each(['bridge.webm', 'bridge.png'])('restores a scene on the same map without resetting playback or fog: %s', async path => {
  const app = {
    maps: run(maps, maps.initialState, 'show', { path }),
    vault: { tree: tree([path]) }, core: {}, scenes: { scenes: [] },
    scene: {}, portraits: { onScreen: [] }, handouts: {}, music: { ambience: [] },
    sounds: { last: {} }, initiative: { combatants: [] },
  } as unknown as AppState;
  dispatch.mockImplementation((module, action, payload) => {
    if (module === 'maps') app.maps = run(maps, app.maps, action, payload);
  });
  const scene = () => ({ ...capture(app), id: 's', include: { map: true } }) as Scene;
  const clear = scene();
  const changes = { kind: 'storm', strength: 0.8, wind: -0.5, sound: true, mist: true };
  app.maps = run(maps, app.maps, 'setWeather', { path, changes });
  const storm = scene();
  app.maps = run(maps, app.maps, 'video', 'pause');
  const clock = app.maps.video;
  const fog = app.maps.maps[path]!.fog;
  await activate(app, clear);
  expect(app.maps.maps[path]!.weather).toBeUndefined();
  await activate(app, storm);
  expect(app.maps.maps[path]!.weather).toEqual(changes);
  await activate(app, { ...clear, map: { path } });
  expect(app.maps.maps[path]!.weather).toEqual(changes);
  app.maps = run(maps, app.maps, 'editWeather', { path, kind: 'vortex' });
  const center = { x: 0.1, y: 0.8 };
  app.maps = run(maps, app.maps, 'editWeather', { path, kind: 'vortex', changes: { color: '#ff6611', center } });
  for (const kind of ['sandstorm', 'leaves']) app.maps = run(maps, app.maps, 'editWeather', { path, kind });
  app.maps = run(maps, app.maps, 'addPortal', { path, id: 'exit', center: { x: 0.8, y: 0.3 } });
  const layered = scene();
  expect(describe(app, layered, 'map')).toContain('maps.weather.vortex × 2');
  await activate(app, clear);
  await activate(app, layered);
  expect(app.maps.maps[path]!.weather?.layers?.map(e => e.kind)).toEqual(['mist', 'vortex', 'sandstorm', 'leaves', 'vortex']);
  expect(app.maps.maps[path]!.weather?.layers?.at(-1)).toMatchObject({ portalId: 'exit', center: { x: 0.8, y: 0.3 } });
  expect(app.maps.maps[path]!.weather?.layers?.[1]).toMatchObject({ color: '#ff6611', center });
  app.maps = run(maps, app.maps, 'editWeather', { path, kind: 'vortex', changes: { color: '' } });
  expect(app.maps.maps[path]!.weather?.layers?.[1]?.color).toBeUndefined();
  expect(app.maps.maps[path]!.weather?.layers?.[1]?.center).toEqual(center);
  expect(app.maps.maps[path]!.fog).toBe(fog);
  expect(app.maps.video).toBe(clock);
});
