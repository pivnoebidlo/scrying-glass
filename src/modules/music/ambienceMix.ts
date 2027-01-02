import type { InitiativeState } from '../initiative/types';
import { zoneDistance } from '../maps/pinZone';
import { tokenViews } from '../maps/tokens';
import type { MapData, MapPin, MapsState } from '../maps/types';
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

export type ListenerPreview = { path: string; id: string; x: number; y: number };

export function soundGain(pin: MapPin, data: MapData, listeners: { x: number; y: number }[]) {
  const s = pin.sound;
  if (!s || !(s.radius > 0 && s.aspect > 0 && s.volume > 0)) return 0;
  let nearest = Infinity;
  for (const t of listeners) {
    nearest = Math.min(nearest, zoneDistance(s, pin, t, data.grid.cells, s.aspect));
  }
  const k = Math.max(0, 1 - nearest);
  // Smoothstep keeps the edge and centre soft.
  return Math.min(1, s.volume) * k * k * (3 - 2 * k);
}

// Only the map on screen contributes a loop. Never write it into a scene's
// ambience list or change the gain of a matching loop chosen by the GM.
export function ambienceMix(music: MusicState, maps: MapsState, initiative?: InitiativeState, preview?: ListenerPreview | null) {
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
  const data = maps.current && maps.maps[maps.current];
  if (data && data.pins.some(p => p.sound)) {
    const tokens = initiative ? tokenViews(data.tokens, initiative) : data.tokens;
    const listeners = tokens.filter(t => !t.hidden && (t.side === 'party' || t.side === 'ally'))
      .map(t => preview?.path === maps.current && preview.id === t.id ? preview : t);
    for (const pin of data.pins) {
      const path = pin.sound?.path;
      if (typeof path !== 'string' || !path.startsWith('sound:ambience/') || loops.some(l => l.path === path)) continue;
      const volume = soundGain(pin, data, listeners);
      if (!(volume > 0)) continue;
      const existing = extra.find(l => l.path === path);
      if (existing) existing.volume = Math.max(existing.volume, volume);
      else extra.push({ path, volume });
    }
  }
  if (!extra.length) return { loops, playing: music.ambiencePlaying };
  return {
    loops: [...loops, ...extra],
    playing: loops.length ? music.ambiencePlaying : !music.weatherMuted,
  };
}
