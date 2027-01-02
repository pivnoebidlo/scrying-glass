import { expect, it } from 'vitest';
import { partyIds, ready } from '../src/modules/maps/triggers';
import maps from '../src/modules/maps/main';
import type { MapsState, MapPin, MapToken } from '../src/modules/maps/types';
import { remap, relinkPinScenes } from '../src/main/packs';
import { ctx, run, tree } from './helpers';

const street = 'A/maps/street.webm';
const cellar = 'A/maps/cellar.jpg';
const hero: MapToken = { id: 'm', combatant: 'c', name: 'Мира', x: .1, y: .1, size: 2, portrait: 'm.jpg', side: 'party', hidden: false };
const gate = (id: string, path: string, pinId: string): MapPin => ({
  id, x: .4, y: .7, color: 'blue', note: '', shown: false, title: '',
  trigger: { scene: false, sfx: null, radius: 2, repeat: false, spent: false, destination: { path, pinId } },
});
const down = gate('down', cellar, 'up');
const up = gate('up', street, 'down');
function setup() {
  let s = run(maps, maps.initialState, 'show', { path: street });
  s = run(maps, s, 'addPin', { path: street, pin: down });
  s = run(maps, s, 'addPin', { path: cellar, pin: up });
  return run(maps, s, 'addTokens', { path: street, tokens: [hero] });
}
const go = (s: MapsState, path = street, entrance = 'down') => run(maps, s, 'teleport', { path, id: hero.id, entrance });

it('moves once to the current exit coordinates, preserving combat, fog and the return gate', () => {
  let s = setup();
  s = run(maps, s, 'updatePin', { path: cellar, id: up.id, changes: { x: .6 } });
  s = run(maps, s, 'addTokens', { path: cellar, tokens: [{ ...hero, id: 'other' }] });
  const a = go(s);
  expect(a.current).toBe(cellar);
  expect(a.video).toBeUndefined();
  expect(a.maps[street]?.tokens).toEqual([]);
  expect(a.maps[street]?.pins[0]?.trigger?.spent).toBe(true);
  expect(a.maps[cellar]?.tokens).toEqual([{ ...hero, x: .6, y: up.y }]);
  expect(a.maps[cellar]?.fog).toBe(s.maps[cellar]?.fog);
  expect(a.maps[cellar]?.pins[0]?.trigger?.spent).toBe(false);
  const b = go(a, cellar, 'up');
  expect(b.video?.started).toBeTypeOf('number');
  expect(b.maps[street]?.tokens).toEqual([{ ...hero, x: down.x, y: down.y }]);
  expect(go(b)).toBe(b);
});
it('does not lose tokens on missing exits, inactive maps or conflicting token ids', () => {
  const s = setup();
  for (const bad of [
    run(maps, s, 'removePin', { path: cellar, id: up.id }),
    run(maps, s, 'clear'),
    run(maps, s, 'addTokens', { path: cellar, tokens: [{ ...hero, combatant: 'x' }] }),
  ]) expect(go(bad)).toBe(bad);
});
it('supports same-map gates without restarting a video', () => {
  const s = run(maps, setup(), 'addPin', { path: street, pin: up });
  const a = go(s, street, 'up');
  expect(a.maps[street]?.tokens).toEqual([{ ...hero, x: down.x, y: down.y }]);
  expect(a.video).toBe(s.video);
});
it('keeps internal exit references on import but drops gates to other adventures', () => {
  const pack = { scenes: [], maps: setup().maps, encounters: [], order: {}, names: {} };
  const copied = remap({ ...pack, maps: relinkPinScenes(pack) }, 'A', 'B');
  expect(copied.maps['B/maps/street.webm']).toMatchObject({ pins: [{ trigger: { destination: { path: 'B/maps/cellar.jpg', pinId: 'up' } } }] });
  const single = relinkPinScenes({ ...pack, maps: { [street]: pack.maps[street] } });
  expect(single[street]).toMatchObject({ pins: [{ trigger: null }] });
  expect(down.trigger?.destination?.path).toBe(cellar);
});

it('a manual click works without a displayed map or any tokens and respects one-shot gates', () => {
  const empty = run(maps, run(maps, setup(), 'removeToken', { path: street }), 'clear');
  const a = run(maps, empty, 'teleport', { path: street, entrance: 'down', id: null });
  expect(a.current).toBe(cellar);
  expect(a.maps[cellar]?.tokens).toEqual([]);
  expect(ready(a.maps[street]!.pins[0]!)).toBe(false);
  expect(run(maps, a, 'teleport', { path: street, entrance: 'down', id: null })).toBe(a);
});

it('a manual click on a single-token gate moves no tokens', () => {
  const a = run(maps, setup(), 'teleport', { path: street, entrance: 'down', id: null, party: [hero.id] });
  expect(a.maps[street]?.tokens).toEqual([hero]);
  expect(a.maps[cellar]?.tokens).toEqual([]);
});

it('a group gate takes visible heroes and allies from either a drop or a click', () => {
  const extras: MapToken[] = (['party', 'ally', 'enemy', 'neutral', 'party'] as const).map((side, i) =>
    ({ ...hero, side, id: 't' + i, combatant: 'c' + i, hidden: i === 4 }));
  const base = run(maps, setup(), 'addTokens', { path: street, tokens: extras });
  const s = run(maps, base, 'updatePin', { path: street, id: 'down', changes: { trigger: { ...down.trigger, wholeParty: true } } });
  const party = partyIds(s.maps[street]!.tokens);
  expect(party).toEqual(['m', 't0', 't1']);
  for (const id of [null, 't1']) {
    const a = run(maps, s, 'teleport', { path: street, entrance: 'down', id, party });
    const moved = a.maps[cellar]!.tokens;
    expect(moved.map(t => t.id).sort()).toEqual(party);
    expect(moved[0]).toMatchObject({ id: id ?? 'm', x: up.x, y: up.y });
    expect(new Set(moved.map(t => t.x)).size).toBe(3);
    expect(a.maps[street]?.tokens).toEqual(extras.slice(2));
  }
  const conflict = run(maps, s, 'addTokens', { path: cellar, tokens: [{ ...extras[1], combatant: 'unrelated' }] });
  expect(run(maps, conflict, 'teleport', { path: street, entrance: 'down', id: hero.id, party })).toBe(conflict);
});

const entrance = { path: 'A/maps/town.png', id: 'town', title: 'Cellar', x: .3, y: .4 };
const exit = { path: cellar, id: 'cellar', title: 'Town', x: .8, y: .2 };
const passage = { from: entrance, to: exit, wholeParty: true, bothWays: true };
const vault = ctx(tree([entrance.path, cellar]));

it('creates both hidden pins atomically and leaves the player screen unchanged until travel', () => {
  const start = run(maps, maps.initialState, 'show', { path: entrance.path });
  const a = run(maps, start, 'createPassage', passage, vault);
  expect(a.current).toBe(entrance.path);
  expect(a.maps[entrance.path]?.fog).toBe(start.maps[entrance.path]?.fog);
  expect(a.maps[cellar]?.fog.base).toBe(a.defaultFog);
  expect(a.maps[entrance.path]?.pins[0]).toMatchObject({
    shown: false, icon: 'door', trigger: { repeat: true, wholeParty: true, destination: { path: cellar, pinId: exit.id } },
  });
  const b = run(maps, a, 'teleport', { path: entrance.path, id: null, entrance: entrance.id });
  expect(b.current).toBe(cellar);
  expect(run(maps, b, 'teleport', { path: cellar, id: null, entrance: exit.id }).current).toBe(entrance.path);
  expect(run(maps, a, 'createPassage', passage, vault)).toBe(a);
});

it('supports a one-way single-token passage, and rejects incomplete or invalid pairs', () => {
  const start = maps.initialState;
  const a = run(maps, start, 'createPassage', { ...passage, wholeParty: false, bothWays: false }, vault);
  expect(a.maps[cellar]?.pins[0]?.trigger).toBeNull();
  expect(a.maps[entrance.path]?.pins[0]?.trigger?.wholeParty).toBe(false);
  for (const to of [{ ...exit, x: NaN }, { ...exit, y: 1.01 }, { ...exit, path: entrance.path }, { ...exit, path: 'gone.png' }]) {
    expect(run(maps, start, 'createPassage', { ...passage, to }, vault)).toBe(start);
  }
});
