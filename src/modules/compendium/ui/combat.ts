import { currentSystem } from '../../../shared/adventures';
import { closeEntryPeek } from '../../../renderer/lib/entry/peek.svelte';
import { openTab } from '../../../renderer/lib/nav';
import { dispatch, store } from '../../../renderer/lib/store.svelte';
import { packCombatant } from '../../../systems/packCombatant';
import { packOf } from '../../../systems/packs';
import type { Combatant } from '../../initiative/types';
import { ui } from '../../initiative/ui/ui.svelte';
import type { EntryItem } from './store.svelte';

export function entryCombatant(item: Pick<EntryItem, 'entry' | 'path'>) {
  const system = currentSystem(store.state.adventures);
  return packCombatant(packOf(system), item.entry, item.path);
}

export async function addEntryToFight(c: Partial<Combatant>) {
  await dispatch('initiative', 'add', { c });
  ui.encounter = null;
  closeEntryPeek();
  openTab('initiative');
}
