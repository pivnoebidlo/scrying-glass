<script lang="ts">
  import { Check, Focus, X } from '@lucide/svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { dispatch } from '../../renderer/lib/store.svelte';
  import type { Combatant } from '../../modules/initiative/types';
  import { dndTracker } from './tracker';

  let { c, system }: { c: Combatant; system: string } = $props();
  const rules = dndTracker.concentration!;
  const hits = $derived(c.focus?.checks ?? []);
  const damage = $derived(hits[0]);
  const choose = (choice: 'pass' | 'fail') =>
    dispatch('initiative', 'concentration', { id: c.id, system, choice });
</script>

{#if damage}
  <div class="check">
    <Focus size={18} />
    <strong role="status">{c.name} · {rules.prompt(rules.dc(damage, system))}</strong>
    <small>{t('dnd.focus.damage', { damage })}{hits.length > 1 ? ' · ' + t('dnd.focus.more', { count: hits.length - 1 }) : ''}</small>
    <div class="choices">
      <button onclick={() => choose('pass')}><Check size={14}/>{t('dnd.focus.pass')}</button>
      <button onclick={() => choose('fail')}><X size={14}/>{t('dnd.focus.fail')}</button>
    </div>
  </div>
{/if}

<style>
  .check, .choices, button { display: flex; align-items: center; gap: 6px; }
  .check { flex-wrap: wrap; padding: 6px 10px; border-left: 3px solid var(--accent); background: var(--accent-soft); font-size: 13px; }
  .choices { margin-left: auto; }
  small { font-size: 12px; color: var(--text-muted); }
  button { padding: 4px 8px; border-radius: var(--radius-s); border: 1px solid var(--border); background: var(--bg-primary); color: var(--text-normal); font-size: 12px; cursor: pointer; }
  button:hover { color: var(--accent); border-color: var(--accent); }
</style>
