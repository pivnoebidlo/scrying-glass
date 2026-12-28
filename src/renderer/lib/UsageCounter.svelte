<script lang="ts">
  import type { Card } from '../../shared/cards';
  import type { SheetResources } from '../../shared/players';
  import type { SheetUsage } from './sheetusage.svelte';
  import { t } from './i18n.svelte';

  let { card, name, counterKey, counter, host, showLimit = false }: {
    card: Card;
    host?: SheetUsage | null;
    name: string;
    counterKey: string;
    counter: NonNullable<SheetResources['counters']>[string];
    showLimit?: boolean;
  } = $props();
  const remaining = $derived(Math.max(0, counter.limit - (host?.used(card)[counterKey] ?? 0)));
  const editable = $derived(host?.count && !host.view && !(host.player && counter.gmOnly));
</script>

<span class="counter" class:phone={host?.player}>
  <span aria-live="polite">{remaining}{showLimit ? ' / ' + counter.limit : ''}</span>
  {#if editable}
    <button class="btn" aria-label={t('pack.counterSpend', { name })} disabled={!remaining}
      onclick={e => { e.stopPropagation(); host?.count?.(card, counterKey, counter.limit, 1); }}>−</button>
    <button class="btn" aria-label={t('pack.counterRestore', { name })} disabled={remaining === counter.limit}
      onclick={e => { e.stopPropagation(); host?.count?.(card, counterKey, counter.limit, -1); }}>+</button>
  {/if}
</span>

<style>
  .counter { display: flex; align-items: center; gap: 4px; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .counter span { min-width: 4ch; margin-inline-end: auto; }
  .counter .btn { display: inline-grid; place-items: center; flex: none; width: 26px; height: 26px; padding: 0; }
  .phone .btn { min-width: 42px; min-height: 42px; }
  @media (pointer: coarse) { .counter .btn { width: 36px; height: 36px; } }
</style>
