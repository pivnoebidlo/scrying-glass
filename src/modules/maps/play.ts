import { darkRange } from './vision';
import { opacity } from './tactics';
import type { MapData, MapToken } from './types';

// Only report conditions we can establish without sampling the rendered map.
// The GM may deliberately leave areas dark or play with physical miniatures.
export function visibilityHint(data: MapData, tokens: MapToken[]) {
  if (data.fog.base === 'hidden' && !data.fog.ops.some(op => op.mode === 'reveal')) return 'fog';
  const config = data.tactics;
  if (!config?.vision) return;
  const party = tokens.filter(t => t.side === 'party' && !t.hidden);
  if (!party.length) return 'party';
  if (!config.night || !config.requireLight || !opacity(config.nightOpacity)) return;
  if (party.some(t => darkRange(t.darkvision)) || tokens.some(t => !t.hidden && t.torch?.lit)) return;
  if (!config.features?.some(f => f.kind === 'light' && !f.extinguished)) return 'light';
}

export const lightingTools = ['wall', 'door', 'light', 'erase'] as const;
export { lightingFeature } from './tactics';
