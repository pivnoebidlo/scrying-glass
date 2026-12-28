<script lang="ts">
  import Inspiration from './Inspiration.svelte';
  import { bestiary } from '../../modules/bestiary/ui/cards.svelte';
  import { isCharacter, type Dnd5eCharacter } from './character';
  import { Focus } from '@lucide/svelte';
  import { dispatch, store } from '../../renderer/lib/store.svelte';
  import { currentSystem } from '../../shared/adventures';
  import { t } from '../../renderer/lib/i18n.svelte';
  import type { Combatant } from '../../modules/initiative/types';
  import type { RoomMember } from '../../shared/lssRoom';
  import { dndTracker } from './tracker';

  let { c, member, target }: { c: Combatant; member?: RoomMember; target?: string } = $props();
  const cardId = $derived(c.side === 'party' && (!target || member?.details?.inspiration == null) ? c.card?.id : undefined);
  const scope = $derived(c.card?.scope);
  let stats = $state.raw<Dnd5eCharacter>();
  $effect(() => {
    void bestiary.rev;
    stats = undefined;
    if (!cardId || !scope || scope === 'srd') return;
    let stale = false;
    window.api.getCard({ scope, id: cardId }).then(card => {
      if (!stale && card && isCharacter(card.stats)) stats = card.stats;
    }).catch(() => {});
    return () => { stale = true; };
  });
  const rules = dndTracker.concentration!;
  const system = $derived(currentSystem(store.state.adventures));
  const active = $derived(c.conditions.some(rules.is));
  const blocked = $derived(target ? member?.current === 0 || member?.details?.conditions?.some(item =>
    rules.breaks(item.id, true)) : c.hp === 0 || c.conditions.some(name => rules.breaks(name)));
  const action = $derived(t(active ? 'dnd.focus.stop' : 'dnd.focus.start'));
</script>

<button class="combat-icon" aria-pressed={active} disabled={!active && blocked}
  aria-label={action + ' · ' + c.name} data-tip={action}
  onclick={() => dispatch('initiative', 'concentration', { id: c.id, system, choice: active ? 'stop' : 'start' })}>
  <Focus size={17} strokeWidth={active ? 3 : 2} />
</button>
{#if c.side === 'party' && (target ? member : !c.card || stats)}
  <Inspiration adventure={store.state.adventures.current} {c} {stats} ref={c.card} {member} name={c.name} />
{/if}
