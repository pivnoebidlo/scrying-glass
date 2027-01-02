import { expect, it } from 'vitest';
import { visibilityHint, lightingFeature } from '../src/modules/maps/play';
import { dataOf } from '../src/modules/maps/data';
import maps from '../src/modules/maps/main';
import { defaultTorch } from '../src/modules/maps/tactics';
import type { MapToken } from '../src/modules/maps/types';

const dark = {
  ...dataOf(maps.initialState, 'bridge.webm'),
  fog: { base: 'revealed' as const, ops: [] },
  tactics: { vision: true, night: true, requireLight: true, remember: true },
};
const hero: MapToken = { id: 'm', name: 'Мира', x: .2, y: .5, size: 1, hidden: false, side: 'party', portrait: null };
const lamp = { id: 'a', kind: 'light' as const, a: { x: .3, y: .5 }, b: { x: .4, y: .5 } };

it('prioritizes manual fog and never suggests a token for a miniature game without party vision', () => {
  expect(visibilityHint({ ...dark, fog: { base: 'hidden', ops: [] } }, [])).toBe('fog');
  expect(visibilityHint({ ...dark, tactics: { night: true } }, [])).toBeUndefined();
  expect(visibilityHint(dark, [{ ...hero, hidden: true }, { ...hero, side: 'ally' }])).toBe('party');
});

it('suggests a torch only when darkness and lack of visible lights both matter', () => {
  const carrier = { ...hero, torch: { ...defaultTorch, lit: true } };
  expect(visibilityHint(dark, [hero, { ...carrier, hidden: true }])).toBe('light');
  expect(visibilityHint(dark, [carrier])).toBeUndefined();
  expect(visibilityHint(dark, [{ ...hero, darkvision: 6 }])).toBeUndefined();
  for (const settings of [{ night: false }, { nightOpacity: 0 }, { requireLight: false }, { features: [lamp] }]) {
    expect(visibilityHint({ ...dark, tactics: { ...dark.tactics, ...settings } }, [hero])).toBeUndefined();
  }
  expect(visibilityHint({ ...dark, tactics: { ...dark.tactics, features: [{ ...lamp, extinguished: true }] } }, [hero])).toBe('light');
});

it('keeps combat templates and weather zones out of the lighting eraser', () => {
  for (const kind of ['light', 'wall', 'door', 'fire', 'poison', 'ruler', 'cone', 'circle', 'magic'] as const) {
    expect(lightingFeature({ ...lamp, kind })).toBe(['light', 'wall', 'door'].includes(kind));
  }
});
