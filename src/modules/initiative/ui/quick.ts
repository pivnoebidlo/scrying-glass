// Быстрое добавление в бой и в заготовку: подсказки по карточкам и вся партия приключения разом.
import { dispatch, store } from '../../../renderer/lib/store.svelte';
import type { CardSummary } from '../../../shared/cards';
import { sameRef } from '../../../shared/cards';
import { inCurrentFamily, systemFor, visibleIn } from '../../../shared/adventures';
import { systemOf } from '../../../systems';
import { fromFields } from '../../../systems/tracker';
import { bestiary } from '../../bestiary/ui/cards.svelte';
import { addToInitiative } from '../../bestiary/ui/combat';
import { partyCandidates, rosterFor } from '../../bestiary/ui/party';

const MAX = 12;

// Система боя или заготовки (у заготовки — её приключения): какие числа у участников.
export function adventureHere(encounter?: string) {
  const s = store.state;
  return encounter ? (s.initiative.encounters.find((e) => e.id === encounter)?.adventure ?? null) : s.adventures.current;
}
export function systemHere(encounter?: string): string {
  return systemFor(store.state.adventures, adventureHere(encounter));
}
export const trackerHere = (encounter?: string) => systemOf(systemHere(encounter)).tracker;

const fold = (s: string) => s.normalize('NFC').toLowerCase().replace(/ё/g, 'е');

// Match original names and translations, but add the preferred language's stat block.
// In "all languages" mode each matching version is independently selectable.
export function suggest(query: string): CardSummary[] {
  const q = fold(query.trim());
  if (!q) return [];
  const adv = store.state.adventures;
  const lang = bestiary.lang;
  const visible = (c: CardSummary) => inCurrentFamily(adv, c.system) &&
    (c.ref.scope !== 'vault' || (c.folder !== undefined && visibleIn(adv, c.folder)));
  const hits: { card: CardSummary; rank: number }[] = [];
  function add(card: CardSummary, match: number) {
    const source = card.ref.scope === 'vault' ? 0 : card.ref.scope === 'library' ? 1 : 2;
    hits.push({ card, rank: match * 3 + source });
  }
  for (const group of bestiary.groups.values()) {
    let best = Infinity;
    for (const card of group) {
      const name = fold(card.name);
      if (!name.includes(q) || !visible(card)) continue;
      const match = name === q ? 0 : name.startsWith(q) ? 1 : 2;
      if (lang === 'all') add(card, match);
      else best = Math.min(best, match);
    }
    if (best === Infinity) continue;
    const versions = group.filter(visible);
    add(versions.find(c => c.lang === lang) ?? versions.find(c => !c.origin) ?? versions[0]!, best);
  }
  return hits
    .sort((a, b) => a.rank - b.rank || a.card.name.localeCompare(b.card.name, 'ru'))
    .slice(0, MAX)
    .map(x => x.card);
}

export function partyOptions(encounter?: string) {
  const { initiative } = store.state;
  const target = encounter ? initiative.encounters.find(e => e.id === encounter) : undefined;
  if (encounter && !target) return [];
  const rows = target?.combatants ?? initiative.combatants;
  return partyCandidates(store.state, adventureHere(encounter)).map(m => ({
    ...m,
    present: rows.some(c => m.card ? sameRef(c.card, m.card.ref) : c.portrait === m.portrait),
  }));
}

export function savedRoster(encounter?: string) {
  return rosterFor(store.state, adventureHere(encounter));
}

export async function addParty(ids: string[], encounter?: string) {
  const root = store.state.vault.root;
  const adventure = adventureHere(encounter);
  let added = 0;
  for (const member of partyOptions(encounter)) {
    if (member.present || !ids.includes(member.id)) continue;
    if (root !== store.state.vault.root || adventure !== adventureHere(encounter)) break;
    if (member.card) await addToInitiative(member.card, { encounter, side: 'party' });
    else {
      const tracker = trackerHere(encounter);
      const numbers = fromFields(tracker.fields, {});
      await dispatch('initiative', 'add', { c: { ...numbers, name: member.title, portrait: member.portrait, side: 'party' }, encounter });
    }
    added++;
  }
  return added;
}
