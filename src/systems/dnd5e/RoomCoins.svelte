<script lang="ts">
  import { bestiary } from '../../modules/bestiary/ui/cards.svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import type { CardRef } from '../../shared/cards';
  import { coinTypes, isCharacter } from './character';

  let { ref, name }: {
    ref: CardRef; name?: string;
  } = $props();

  let coins = $state.raw<Record<string, number>>();
  $effect(() => {
    // Inventory updates from a phone invalidate the card, independently of LSS events.
    void bestiary.rev;
    const { scope, id } = ref;
    let stale = false;
    window.api.getCard({ scope, id }).then(card => {
      if (!stale) coins = card && isCharacter(card.stats) ? card.stats.coins ?? {} : undefined;
    }).catch(() => { if (!stale) coins = undefined; });
    return () => { stale = true; };
  });
</script>

<div class="balances">
  <span>{t('dnd.ce.coins')}{name ? ' · ' + name : ''}</span>
  <div>
    {#if coins}
      {#each coinTypes as k}<span>{coins[k] ?? 0} {t(`dnd.coinShort.${k}`)}</span>{/each}
    {:else}
      <span>—</span>
    {/if}
  </div>

</div>

<style>
  .balances, .balances div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
  .balances { flex-basis: 100%; color: var(--text-muted); overflow-wrap: anywhere; }
  .balances div { color: var(--text-normal); padding: 4px 8px; border-radius: 6px; background: var(--bg-primary); }
  .balances div span { white-space: nowrap; }
</style>
