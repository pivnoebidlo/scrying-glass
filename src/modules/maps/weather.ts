export const WEATHER = ['clear', 'rain', 'snow', 'mist', 'storm', 'sandstorm', 'leaves', 'embers', 'fireflies', 'vortex'] as const;
export type WeatherKind = typeof WEATHER[number];
export interface WeatherEffect {
  kind: WeatherKind;
  strength: number; // 0..1
  wind: number; // -1 left, +1 right
  sound?: boolean;
  portalId?: string;
  color?: string; // vortex glow, #rrggbb
  // Fractions of the map, independent of the current player's viewport.
  center?: { x: number; y: number };
  mist: boolean; // additional low cloud with precipitation
}

// The first effect stays at the top level so older readers still show it.
export interface Weather extends WeatherEffect {
  layers?: WeatherEffect[];
}

export const MAX_PORTALS = 12;
export const portalKey = (effect: WeatherEffect) => effect.portalId ?? 'primary';

export const CLEAR: Weather = { kind: 'clear', strength: 0.6, wind: 0.2, mist: false };

// Packs can come from older or newer versions. Unknown weather must leave the map usable.
function effectOf(value?: Partial<WeatherEffect> | null): WeatherEffect {
  if (!value?.kind || !WEATHER.includes(value.kind) || value.kind === 'clear') return CLEAR;
  const bound = (v: number | undefined, min: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(1, v)) : fallback;
  return {
    kind: value.kind,
    strength: bound(value.strength, 0, CLEAR.strength),
    wind: bound(value.wind, -1, CLEAR.wind),
    ...(value.kind === 'vortex' ? { center: {
      x: bound(value.center?.x, 0, 0.5), y: bound(value.center?.y, 0, 0.5),
    } } : {}),
    ...(value.kind === 'vortex' && typeof value.portalId === 'string' && /^[a-z0-9-]{1,64}$/i.test(value.portalId)
      ? { portalId: value.portalId } : {}),
    ...(value.kind === 'vortex' && typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color)
      ? { color: value.color.toLowerCase() } : {}),
    mist: value.mist === true,
    ...(value.sound === true ? { sound: true } : {}),
  };
}

function pack([first, ...layers]: WeatherEffect[]): Weather {
  if (!first) return CLEAR;
  return layers.length ? { ...first, layers } : first;
}

export function weatherOf(value?: Partial<Weather> | null): Weather {
  const first = effectOf(value);
  if (first.kind === 'clear' || !Array.isArray(value?.layers)) return first;
  const effects = [first];
  for (const raw of value.layers) {
    const effect = effectOf(raw);
    if (effect.kind === 'vortex') {
      const portals = effects.filter(e => e.kind === 'vortex');
      if (portals.length < MAX_PORTALS && !portals.some(e => portalKey(e) === portalKey(effect))) effects.push(effect);
    } else if (effect.kind !== 'clear' && !effects.some(e => e.kind === effect.kind)) effects.push(effect);
    if (effects.length === WEATHER.length - 2 + MAX_PORTALS) break;
  }
  return pack(effects);
}

export function weatherLayers({ layers = [], ...first }: Weather): WeatherEffect[] {
  if (first.kind === 'clear') return [];
  const effects = [first, ...layers];
  // The old mist checkbox drew clouds at half the standalone opacity.
  const legacy = effects.find(e => e.mist);
  if (!legacy) return effects;
  if (!effects.some(e => e.kind === 'mist')) {
    effects.push(effectOf({ kind: 'mist', strength: legacy.strength / 2, wind: legacy.wind }));
  }
  return effects.map(e => ({ ...e, mist: false }));
}

export function editWeatherLayer(current: Weather | undefined, kind: WeatherKind, changes?: Partial<WeatherEffect>, portalId?: string): Weather {
  if (kind === 'clear') return CLEAR;
  const effects = weatherLayers(weatherOf(current));
  const index = effects.findIndex(e => e.kind === kind && (kind !== 'vortex' || !portalId || portalKey(e) === portalId));
  if (changes) {
    if (index >= 0) effects[index] = effectOf({ ...effects[index], ...changes, portalId: effects[index]?.portalId, kind });
  } else if (index >= 0) {
    effects.splice(index, 1);
  } else if (!portalId) {
    effects.push(effectOf({ kind }));
  }
  return pack(effects);
}

export function addPortal(current: Weather | undefined, portalId: string, center: { x: number; y: number }) {
  const effects = weatherLayers(weatherOf(current));
  return weatherOf(pack([...effects, effectOf({ kind: 'vortex', portalId, center })]));
}
