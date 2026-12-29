import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { ambienceMix } from '../src/modules/music/ambienceMix';
import music from '../src/modules/music/main';
import maps from '../src/modules/maps/main';
import { CLEAR, weatherOf } from '../src/modules/maps/weather';
import { lightning } from '../src/modules/maps/weatherRender';
import { ctx, run, tree } from './helpers';

const path = 'A/maps/forest.png';

it('saves weather per still map, leaving fog, tokens and other maps alone', () => {
  const other = 'A/maps/town.jpg';
  const base = run(maps, maps.initialState, 'open', { path: other });
  const hidden = run(maps, base, 'show', { path });
  const rain = run(maps, hidden, 'setWeather', { path, changes: { kind: 'rain', wind: -0.5 } });
  const mist = run(maps, rain, 'setWeather', { path, changes: { mist: true, strength: 0.9 } });
  const restored = maps.init!(JSON.parse(JSON.stringify(mist)), ctx(tree([other, path])));
  expect(restored.maps[path]?.weather).toEqual({ kind: 'rain', strength: 0.9, wind: -0.5, mist: true });
  expect(restored.maps[other]).toEqual(base.maps[other]);
  expect(restored.maps[path]?.fog).toEqual(hidden.maps[path]?.fog);
  expect(run(maps, restored, 'setWeather', { path, changes: { kind: 'clear' } })).toEqual(hidden);
});

it('handles older maps and malformed packs', () => {
  expect(weatherOf()).toEqual(CLEAR);
  expect(weatherOf(JSON.parse('{"kind":"unknown"}'))).toEqual(CLEAR);
  expect(weatherOf({ kind: 'snow', strength: 100, wind: -20 })).toMatchObject({ strength: 1, wind: -1 });
  expect(weatherOf({ kind: 'storm', strength: NaN }).strength).toBe(CLEAR.strength);
});

it('lightning uses separated pulses on the same timeline for all windows', () => {
  expect(lightning(4)).toBe(1);
  expect(lightning(4 + 37)).toBe(1);
  expect(lightning(6)).toBeLessThan(0.01);
  expect(lightning(4.2)).toBeLessThan(lightning(4.1));
});

it.each(['bridge.mp4', 'lake.webm', 'village.png'])('mixes one optional weather loop only while showing %s', file => {
  const withRain = run(maps, maps.initialState, 'setWeather', { path: file, changes: { kind: 'rain', sound: true } });
  const m = music.initialState;
  expect(ambienceMix(m, withRain).loops).toEqual([]);
  const shown = run(maps, withRain, 'show', { path: file });
  const rain = 'sound:ambience/Дождь.m4a';
  expect(ambienceMix(m, shown)).toMatchObject({ playing: true, loops: [{ path: rain }] });
  expect(ambienceMix(run(music, m, 'toggleAmbience'), shown).playing).toBe(false);
  const own = run(music, m, 'toggleAmbient', { path: rain });
  expect(ambienceMix(own, shown).loops).toBe(own.ambience);
  for (const kind of ['snow', 'storm', 'rain', 'sandstorm', 'leaves']) {
    const next = run(maps, shown, 'setWeather', { path: file, changes: { kind } });
    expect(next.video).toBe(shown.video);
    const mix = ambienceMix(own, next);
    expect(mix.loops.length).toBe(kind === 'rain' ? 1 : 2);
    expect(mix.loops.every(loop => existsSync(loop.path.replace('sound:', 'resources/sounds/')))).toBe(true);
  }
  for (const changes of [{ kind: 'clear' }, { kind: 'mist' }, { sound: false }]) {
    expect(ambienceMix(m, run(maps, shown, 'setWeather', { path: file, changes })).loops).toEqual([]);
  }
  expect(ambienceMix(m, run(maps, shown, 'clear')).loops).toEqual([]);
  expect(own.ambience).toEqual([{ path: rain, volume: 0.7 }]);
});

it.each(['bridge.webm', 'forest.png'])('edits independent effects without disturbing fog or playback on %s', path => {
  const shown = run(maps, maps.initialState, 'show', { path });
  const op = { mode: 'reveal', kind: 'rect', x: 0, y: 0, w: 0.5, h: 1 };
  let state = run(maps, shown, 'addFog', { path, op });
  const fog = state.maps[path]!.fog;
  const edit = (kind: string, changes?: object) => {
    state = run(maps, state, 'editWeather', { path, kind, changes });
    expect(state.maps[path]!.fog).toBe(fog);
    expect(state.video).toBe(shown.video);
  };
  edit('rain');
  edit('rain', { strength: 0.5, sound: true });
  edit('vortex');
  const center = { x: 0.3, y: 0.7 };
  edit('vortex', { center, strength: 1, sound: true });
  const mix = () => ambienceMix(music.initialState, state).loops;
  expect(mix().map(l => l.volume)).toEqual([0.4, 0.8]);
  edit('rain');
  expect(state.maps[path]!.weather).toMatchObject({ kind: 'vortex', center, strength: 1 });
  expect(mix()).toHaveLength(1);
  edit('rain');
  edit('vortex', { sound: false });
  expect(mix()).toEqual([]);
  expect(state.maps[path]!.weather?.center).toEqual(center);
  edit('clear');
  expect(state.maps[path]!.weather).toBeUndefined();
});

it('ignores repeated, nested and unknown effects in imported weather', () => {
  const weather = weatherOf(JSON.parse('{"kind":"rain","layers":[null,{"kind":"rain"},{"kind":"other"},{"kind":"snow","strength":9,"layers":[{"kind":"storm"}]}]}'));
  expect(weather.layers).toEqual([{ kind: 'snow', strength: 1, wind: 0.2, mist: false }]);
});

it.each(['tower.png', 'tower.webm'])('keeps effect exclusions separate from fog and scenes on %s', path => {
  const rect = { kind: 'rect', mode: 'hide', x: 0.1, y: 0.1, w: 0.4, h: 0.4 };
  const brush = { kind: 'brush', mode: 'reveal', points: [0.2, 0.2], r: 0.02 };
  const base = run(maps, maps.initialState, 'show', { path });
  const masked = run(maps, base, 'maskEffects', { path, op: rect });
  const erased = run(maps, masked, 'maskEffects', { path, op: brush });
  expect(erased.maps[path]?.effectMask).toEqual([rect, brush]);
  const next = run(maps, erased, 'show', { path, weather: weatherOf({ kind: 'embers', sound: true }) });
  expect(next.video).toBe(base.video);
  expect(next.maps[path]?.fog).toBe(base.maps[path]?.fog);
  expect(ambienceMix(music.initialState, next).loops[0]?.path).toContain('Костёр');
  const undone = run(maps, next, 'maskEffects', { path, op: 'undo' });
  expect(undone.maps[path]?.effectMask).toEqual([rect]);
  const cleared = run(maps, undone, 'maskEffects', { path, op: 'clear' });
  expect(cleared.maps[path]?.effectMask).toBeUndefined();
  expect(cleared.maps[path]?.weather).toEqual(next.maps[path]?.weather);
});
