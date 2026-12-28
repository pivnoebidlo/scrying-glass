import type { CardRef } from '../shared/cards';
import type { RestTarget } from '../shared/rest';
import type { InitiativeState } from '../modules/initiative/types';
import type { PlayersState } from '../modules/players/main';
import { healthOf, localHealthMax, writeHealth } from '../modules/initiative/health';
import { tableCharacter } from '../modules/initiative/table';
import { systemOf } from '../systems';

type State = { initiative: InitiativeState; players: PlayersState };

export function restCandidate(state: State, ref: CardRef) {
  const card = tableCharacter(ref);
  if (!card || !systemOf(card.system).rest) return;
  const max = localHealthMax(ref);
  const hp = max ? healthOf(state.initiative, ref, max) : undefined;
  return { ref, card, hp, usage: state.players.used[ref.id] ?? {} };
}

// Compute the entire selection before committing either module. Recheck links and dice in the queues.
export function restSheets(state: State, targets: RestTarget[]): State | undefined {
  if (!Array.isArray(targets) || !targets.length) return;
  let initiative = state.initiative;
  const used = { ...state.players.used };
  const seen = new Set<string>();
  for (const { ref, request } of targets) {
    if (!ref || seen.has(ref.id)) return;
    seen.add(ref.id);
    const candidate = restCandidate(state, ref);
    if (!candidate?.hp) return;
    const { card, hp, usage } = candidate;
    const result = systemOf(card.system).rest?.(card.stats, hp, usage, request);
    if (!result) return;
    initiative = writeHealth(initiative, ref, result.hp);
    used[ref.id] = result.usage;
  }
  return { initiative, players: { ...state.players, used } };
}
