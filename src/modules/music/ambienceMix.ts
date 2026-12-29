import type { MapsState } from '../maps/types';
import { weatherLayers, weatherOf } from '../maps/weather';
import type { MusicState } from './types';

const sounds = {
  embers: 'sound:ambience/Костёр.m4a',
  sandstorm: 'sound:ambience/Пустынный ветер.m4a',
  leaves: 'sound:ambience/Ветер в кронах.m4a',
  vortex: 'sound:ambience/Ветер в трубе.m4a',
  rain: 'sound:ambience/Дождь.m4a',
  storm: 'sound:ambience/Гроза.m4a',
  snow: 'sound:ambience/Зимний ветер.m4a',
};

// Only the map on screen contributes a loop. Never write it into a scene's
// ambience list or change the gain of a matching loop chosen by the GM.
export function ambienceMix(music: MusicState, maps: MapsState) {
  const loops = music.ambience;
  const weather = weatherOf(maps.current ? maps.maps[maps.current]?.weather : undefined);
  const extra: { path: string; volume: number }[] = [];
  for (const { kind, sound, strength } of weatherLayers(weather)) {
    if (!sound || !strength || kind === 'clear' || kind === 'mist' || kind === 'fireflies') continue;
    const path = sounds[kind];
    if (loops.some(loop => loop.path === path)) continue;
    const existing = extra.find(loop => loop.path === path);
    if (existing) existing.volume = Math.max(existing.volume, strength * 0.8);
    else extra.push({ path, volume: strength * 0.8 });
  }
  if (!extra.length) return { loops, playing: music.ambiencePlaying };
  return {
    loops: [...loops, ...extra],
    playing: loops.length ? music.ambiencePlaying : !music.weatherMuted,
  };
}
