import { expect, it, vi } from 'vitest';
import { suggest } from '../src/modules/initiative/ui/quick';
import { addToInitiative } from '../src/modules/bestiary/ui/combat';
import { dispatch } from '../src/renderer/lib/store.svelte';
vi.mock('../src/modules/portraits/library', () => ({}));

const { cards } = vi.hoisted(() => ({
  cards: {
    filters: { lang: '' },
    get lang() { return this.filters.lang || 'ru'; },
    get groups() {
      const [ru, boss, en, hero, other, foreign, bossEn, untranslated] = this.all;
      return new Map([
        ['g', [en!, ru!]], ['boss', [bossEn!, boss!]], ['hero', [hero!]], ['other', [other!]],
        ['foreign', [foreign!]], ['untranslated', [untranslated!]],
      ]);
    },
    all: [
      { ref: { scope: 'srd', id: 'g' }, name: 'Гоблин', system: 'dnd5e-2014', lang: 'ru',
        side: 'enemy', images: [], combat: { hp: 7, ac: 15, initiative: 2 } },
      { ref: { scope: 'library', id: 'boss' }, name: 'Гоблин-босс', system: 'dnd5e-2024', lang: 'ru' },
      { ref: { scope: 'srd', id: 'en' }, name: 'Goblin', system: 'dnd5e-2014', lang: 'en' },
      { ref: { scope: 'vault', id: 'hero' }, folder: 'A/party', name: 'Мира', system: 'dnd5e-2024', lang: 'ru' },
      { ref: { scope: 'vault', id: 'other' }, folder: 'B/monsters', name: 'Гоблин', system: 'dnd5e-2024', lang: 'ru' },
      { ref: { scope: 'srd', id: 'other-system' }, name: 'Гоблин', system: 'fate-core', lang: 'ru' },
      { ref: { scope: 'srd', id: 'boss-en' }, name: 'Goblin Boss', system: 'dnd5e-2024', lang: 'en' },
      { ref: { scope: 'library', id: 'orc' }, name: 'Orc', system: 'dnd5e-2014', lang: 'en' },
    ],
  },
}));
vi.mock('../src/modules/bestiary/ui/cards.svelte', () => ({ bestiary: cards }));
vi.mock('../src/renderer/lib/store.svelte', () => ({
  dispatch: vi.fn(),
  store: { state: { adventures: { current: 'A', list: ['A', 'B'], systems: { A: 'dnd5e-2024' } }, initiative: { combatants: [] } } },
}));

it('suggests SRD and library monsters in the interface language and adds the selected stat block', async () => {
  cards.filters.lang = '';
  const matches = suggest(' гоблин ');
  expect(matches.map(c => c.name)).toEqual(['Гоблин', 'Гоблин-босс']);
  const english = suggest(' GoBLin ');
  expect(english).toEqual(matches);
  expect(suggest('Goblin Boss').map(c => c.name)).toEqual(['Гоблин-босс']);
  expect(suggest('Orc').map(c => c.name)).toEqual(['Orc']);
  await addToInitiative(english[0]!);
  expect(dispatch).toHaveBeenCalledWith('initiative', 'add', expect.objectContaining({
    c: expect.objectContaining({ name: 'Гоблин', side: 'enemy', hp: 7, ac: 15, card: matches[0]!.ref }),
  }));
});

it('honours explicit languages and all languages without hiding party members', () => {
  cards.filters.lang = 'en';
  expect(suggest('Гоблин').map(c => c.name)).toEqual(['Goblin', 'Goblin Boss']);
  expect(suggest('Мир').map(c => c.name)).toEqual(['Мира']);
  cards.filters.lang = 'all';
  expect(suggest('gob').map(c => c.name)).toEqual(['Goblin', 'Goblin Boss']);
  expect(suggest('гоб').map(c => c.name)).toEqual(['Гоблин-босс', 'Гоблин']);
});
