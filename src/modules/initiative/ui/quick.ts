// Быстрое добавление в бой и в заготовку: подсказки по карточкам и вся партия приключения разом.
import { dispatch, store } from '../../../renderer/lib/store.svelte';
import type { CardSummary } from '../../../shared/cards';
import { sameRef } from '../../../shared/cards';
import { inCurrentFamily, systemFor, visibleIn } from '../../../shared/adventures';
import { systemOf } from '../../../systems';
import { fromFields } from '../../../systems/tracker';
import { bestiary, connectCards } from '../../bestiary/ui/cards.svelte';
import { addToInitiative } from '../../bestiary/ui/combat';
import { caption, imageGroups } from '../../portraits/library';

const MAX = 12;

// Система боя или заготовки (у заготовки — её приключения): какие числа у участников.
export function systemHere(encounter?: string): string {
  const s = store.state;
  const adventure = encounter ? (s.initiative.encounters.find((e) => e.id === encounter)?.adventure ?? null) : s.adventures.current;
  return systemFor(s.adventures, adventure);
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

// Вся партия текущего приключения, кого ещё нет в бою (или в заготовке): карточки персонажей игроков
// и портреты из папок партии без карточки. Возвращает, сколько добавлено.
export async function addParty(encounter?: string): Promise<number> {
  await connectCards();
  const app = store.state;
  const list = () => {
    const s = store.state.initiative;
    return encounter ? (s.encounters.find((e) => e.id === encounter)?.combatants ?? []) : s.combatants;
  };
  let added = 0;
  const cards = bestiary.all.filter(
    (c) => c.kind === 'character' && c.ref.scope === 'vault' && c.folder !== undefined && visibleIn(app.adventures, c.folder)
  );
  for (const c of cards) {
    if (list().some((x) => sameRef(x.card, c.ref))) continue;
    await addToInitiative(c, { encounter, side: 'party' });
    added++;
  }
  const tree = app.vault.tree;
  const portraits = tree ? imageGroups(tree, app.vault.name, 'party', app.adventures).flatMap((g) => g.items.map((f) => f.path)) : [];
  for (const path of portraits) {
    if (bestiary.cardFor(path) || list().some((x) => x.portrait === path)) continue;
    // Числа — как у участника, введённого вручную с пустыми полями (в Fate — обычные дорожки стресса).
    const numbers = fromFields(trackerHere(encounter).fields, {});
    await dispatch('initiative', 'add', { c: { ...numbers, name: caption(app.portraits, path), portrait: path, side: 'party' }, encounter });
    added++;
  }
  return added;
}
