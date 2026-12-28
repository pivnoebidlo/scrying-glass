// The party of the current adventure as map tokens: player character cards and portraits of the party folders.
import type { AppState } from '../../../shared/types';
import { connectCards } from '../../bestiary/ui/cards.svelte';
import { currentParty } from '../../bestiary/ui/party';
import type { MapToken } from '../types';

export type PartyToken = Pick<MapToken, 'size' | 'name' | 'portrait' | 'side' | 'hidden'>;

export async function partyTokens(app: Pick<AppState, 'adventures' | 'vault' | 'portraits' | 'initiative'>): Promise<PartyToken[]> {
  await connectCards();
  return currentParty(app).map(({ title, portrait }) => ({ size: 1, name: title, portrait, side: 'party', hidden: false }));
}
