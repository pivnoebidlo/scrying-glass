import { currentSystem } from '../../../shared/adventures';
import { closeEntryPeek } from '../../../renderer/lib/entry/peek.svelte';
import { openTab } from '../../../renderer/lib/nav';
import { dispatch, store } from '../../../renderer/lib/store.svelte';
import { systemUi } from '../../../systems/ui';
import type { Combatant } from '../../initiative/types';
import { ui } from '../../initiative/ui/ui.svelte';
import type { EntryItem } from './store.svelte';

export function entryCombatant(item: Pick<EntryItem, 'entry' | 'path'>) {
  const system = currentSystem(store.state.adventures);
  return systemUi(system)?.combatantFromEntry?.(item.entry, item.path) ?? null;
}

export async function addEntryToFight(c: Partial<Combatant>) {
  await dispatch('initiative', 'add', { c });
  ui.encounter = null;
  closeEntryPeek();
  openTab('initiative');
}
