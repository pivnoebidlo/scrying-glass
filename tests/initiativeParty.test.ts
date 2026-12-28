import { beforeEach, expect, it, vi } from 'vitest';
import { partyTokens } from '../src/modules/maps/ui/party';
import { run, tree } from './helpers';
import initiative from '../src/modules/initiative/main';
import { addParty, partyOptions, savedRoster } from '../src/modules/initiative/ui/quick';
import { store } from '../src/renderer/lib/store.svelte';
import { addToInitiative } from '../src/modules/bestiary/ui/combat';

vi.mock('../src/renderer/lib/store.svelte', () => ({ store: {}, dispatch: vi.fn() }));
vi.mock('../src/modules/bestiary/ui/combat', () => ({ addToInitiative: vi.fn() }));
vi.mock('../src/modules/portraits/library', () => ({ caption: (_: unknown, p: string) => p }));
vi.mock('../src/modules/bestiary/ui/cards.svelte', () => {
  function hero(id: string, folder: string, system = 'dnd5e-2014') {
    return { ref: { scope: 'vault', id }, name: id, kind: 'character', folder, system, portrait: null };
  }
  return { connectCards: vi.fn(), bestiary: {
    all: [
      { ...hero('a', 'A/party'), portrait: 'A/party/a.jpg' }, hero('b', 'B/party'), hero('extra', 'Sup/party'),
      hero('other', 'A/party', 'fate-core'), hero('root', 'party'), hero('npc', 'A/npc'), hero('noPic', 'A/party/group'),
    ],
    cardFor: (path: string) => path === 'A/party/a.jpg',
  } };
});

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(store, { state: {
    vault: { root: '/vault', tree: tree(['A/party/a.jpg', 'A/party/new.png', 'A/party/group/noPic.json',
      'B/party/b.json', 'Sup/party/extra.json', 'party/root.json']) },
    adventures: { current: 'A', list: ['A', 'B', 'Sup'], systems: { A: 'dnd5e-2014', B: 'dnd5e-2014' }, uses: { A: ['Sup'] } },
    initiative: { ...initiative.initialState, encounters: [{ id: 'battle', adventure: 'B', combatants: [] }] },
  } });
});

it('limits members to the adventure and system, keeping standalone portraits and heroes without pictures', () => {
  expect(partyOptions().map(m => m.id).sort()).toEqual(['A/party/new.png', 'vault:a', 'vault:noPic']);
  expect(partyOptions('battle').map(m => m.id)).toEqual(['vault:b']);
  expect(partyOptions('deleted')).toEqual([]);
  store.state.adventures.current = null;
  expect(partyOptions().map(m => m.id)).toEqual(['vault:root']);
});

it('remembers each roster and skips stale, unchecked and already present heroes', async () => {
  const s = store.state;
  s.initiative = run(initiative, s.initiative, 'saveRoster', { adventure: 'A', ids: ['vault:noPic', 'vault:a', 'vault:b'] });
  s.initiative = run(initiative, s.initiative, 'saveRoster', { adventure: 'B', ids: ['vault:b'] });
  expect(savedRoster('battle')).toEqual(['vault:b']);
  Object.assign(s.initiative, { combatants: [{ card: { scope: 'vault', id: 'a' } }] });
  expect(await addParty(savedRoster()!)).toBe(1);
  expect(addToInitiative).toHaveBeenCalledWith(expect.objectContaining({ name: 'noPic' }), expect.objectContaining({ side: 'party' }));
});

it('uses the saved roster for map tokens, including a standalone portrait', async () => {
  const s = store.state;
  s.initiative = run(initiative, s.initiative, 'saveRoster', { adventure: 'A', ids: ['vault:noPic', 'A/party/new.png'] });
  const tokens = await partyTokens(s);
  expect(tokens.map(t => t.name).sort()).toEqual(['A/party/new.png', 'noPic']);
});
