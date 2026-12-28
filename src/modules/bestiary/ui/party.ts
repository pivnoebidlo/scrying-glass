import type { AppState } from '../../../shared/types';
import { refKey, type CardSummary } from '../../../shared/cards';
import { adventureOf, inCurrentFamily } from '../../../shared/adventures';
import { roleFolders, allFiles } from '../../../shared/vault';
import { caption } from '../../portraits/library';
import { bestiary } from './cards.svelte';

type PartyState = Pick<AppState, 'adventures' | 'vault' | 'portraits' | 'initiative'>;

interface PartyMember {
  id: string;
  title: string;
  portrait: string | null;
  card?: CardSummary;
}

// A supplement or shared folder may be visible without being part of this party.
export function partyCandidates(app: PartyState, current = app.adventures.current): PartyMember[] {
  const { adventures, vault, portraits } = app;
  if (!vault.tree) return [];
  const scope = { ...adventures, current };
  const folders = roleFolders(vault.tree, 'party', vault.name)
    .map(r => r.folder).filter(f => adventureOf(scope, f.path) === current);
  const choices: PartyMember[] = [];
  for (const card of bestiary.all) {
    if (card.kind !== 'character' || card.ref.scope !== 'vault' || !card.folder ||
        adventureOf(scope, card.folder) !== current ||
        !folders.some(f => f.path === card.folder || card.folder?.startsWith(f.path + '/')) ||
        !inCurrentFamily(scope, card.system)) continue;
    choices.push({ id: refKey(card.ref), title: card.name, portrait: card.portrait, card });
  }
  for (const folder of folders) {
    for (const { path } of allFiles(folder, 'image')) {
      if (adventureOf(scope, path) !== current || bestiary.cardFor(path)) continue;
      choices.push({ id: path, portrait: path, title: caption(portraits, path) });
    }
  }
  return choices.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
}

export function rosterFor(app: PartyState, current = app.adventures.current) {
  const ids = app.initiative.rosters?.[current ?? ''];
  return Array.isArray(ids) ? ids : undefined;
}

export function currentParty(app: PartyState) {
  const ids = rosterFor(app);
  return partyCandidates(app).filter(m => !ids || ids.includes(m.id));
}
