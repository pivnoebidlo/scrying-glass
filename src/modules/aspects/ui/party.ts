// Персонажи партии текущего приключения (карточки Fate в папках партии) — для жетонов судьбы. Восстановление —
// из карточки. Список карточек — $state.raw, его можно передавать через IPC как есть.
import { dispatch, store } from '../../../renderer/lib/store.svelte';
import { currentParty } from '../../bestiary/ui/party';
import { connectCards } from '../../bestiary/ui/cards.svelte';

// Возвращает, сколько персонажей в списке после добавления (новых и обновлённых).
export async function addParty(): Promise<number> {
  await connectCards();
  const list = [];
  for (const { card: c } of currentParty(store.state)) {
    if (!c) continue;
    const card = await window.api.getCard(c.ref);
    // The pack's «refresh» field (none — 3, as the rules start a character).
    const r = (card?.stats as { refresh?: unknown } | undefined)?.refresh;
    const refresh = typeof r === 'number' ? r : 3;
    list.push({ name: c.name, portrait: c.images[0] ?? null, card: c.ref, refresh });
  }
  if (list.length) await dispatch('aspects', 'addHolders', { list });
  return list.length;
}
