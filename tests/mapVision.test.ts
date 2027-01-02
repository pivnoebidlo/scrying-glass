import { describe, expect, it } from 'vitest';
import { defaultTorch, type Feature, type Tactics } from '../src/modules/maps/tactics';
import type { TokenView } from '../src/modules/maps/tokens';
import { visionPlan } from '../src/modules/maps/vision';

const hero: TokenView = { id: 'hero', name: 'Руна', side: 'party', portrait: null, x: .25, y: .5,
  size: 1, hidden: false, turn: false, down: false, wound: 0 };
const img = { w: 1600, h: 800 };
const night: Tactics = { vision: true, night: true, requireLight: true, range: 10 };
const target = { x: .625, y: .5 };
const door: Feature = { id: 'd', kind: 'door', a: { x: .5, y: 0 }, b: { x: .5, y: 1 } };
const lamp: Feature = { id: 'l', kind: 'light', a: { x: .7, y: .5 }, b: { x: .85, y: .5 } };
const torch = { ...defaultTorch, lit: true, radius: 8 };
const plan = (tokens: TokenView[], config = night) => visionPlan(config, tokens, img, 20);

describe('individual party vision', () => {
  it('inherits the map range on existing maps, overrides in cells and resets to the default', () => {
    const old = { ...night, requireLight: undefined };
    expect(plan([hero], old).visible(target)).toBe(true);
    expect(plan([{ ...hero, sightRange: 5 }], old).visible(target)).toBe(false);
    expect(plan([{ ...hero, sightRange: null }], old).visible(target)).toBe(true);
    expect(plan([{ ...hero, sightRange: 4 }], old).visible({ x: .25, y: .9 })).toBe(true);
    expect(plan([hero], { ...night, night: false }).visible(target)).toBe(true);
    expect(plan([hero], { ...night, nightOpacity: 0 }).visible(target)).toBe(true);
  });

  it('combines only visible heroes and keeps darkvision independent of ordinary range', () => {
    const elf = { ...hero, id: 'elf', sightRange: 2, darkvision: 8 };
    expect(plan([hero]).visible(target)).toBe(false);
    expect(plan([hero, elf]).visible(target)).toBe(true);
    expect(plan([hero, { ...elf, hidden: true }]).visible(target)).toBe(false);
    expect(plan([hero, { ...elf, side: 'enemy' }]).visible(target)).toBe(false);
    expect(plan([elf]).visible({ ...target, x: .7 })).toBe(false);
    expect(plan([], { ...night, vision: false }).visible(target)).toBe(true);
  });

  it('needs both illumination and a line of sight, even through an open doorway', () => {
    const lit = { ...night, features: [lamp, { ...door, open: true }] };
    expect(plan([hero], lit).visible(target)).toBe(true);
    expect(plan([hero], lit).visible({ x: .35, y: .5 })).toBe(false);
    expect(plan([{ ...hero, sightRange: 4 }], lit).visible(target)).toBe(false);
    expect(plan([{ ...hero, darkvision: 12 }], { ...night, features: [lamp, door] }).visible(target)).toBe(false);
    expect(plan([hero], { ...night, features: [{ ...lamp, extinguished: true }] }).visible(target)).toBe(false);
  });

  it('checks shadows from the light source independently from the observer', () => {
    const observer = { ...hero, x: .6 };
    const carrier = { ...hero, id: 'npc', side: 'enemy' as const, torch };
    expect(plan([observer, carrier]).visible(target)).toBe(true);
    expect(plan([observer, { ...carrier, hidden: true }]).visible(target)).toBe(false);
    expect(plan([observer, carrier], { ...night, features: [door] }).visible(target)).toBe(false);
  });
});
