<script lang="ts">
  import { t } from '../../../renderer/lib/i18n.svelte';
  import type { PlayerRow } from '../../../shared/players';
  import { players } from './players.svelte';

  let { row }: { row: PlayerRow } = $props();
  let busy = $state(false);
  async function change(input: HTMLInputElement) {
    const allow = input.checked;
    input.checked = row.lss === 'on';
    busy = true;
    try { players.status = await window.api.allowPhoneLss(row.token, allow); }
    finally { busy = false; }
  }
</script>

{#if row.lss}
  {#if row.lss === 'read'}
    <small>{t('pl.lssEnable')}</small>
  {:else}
    <label>
      <input type="checkbox" checked={row.lss === 'on'} disabled={busy} onchange={e => change(e.currentTarget)} />
      {t('pl.lssAllow')}
    </label>
    {#if row.lss === 'on'}<small>{t('pl.lssLinkHint')}</small>{/if}
  {/if}
{/if}

<style>
  label, small { display: flex; align-items: center; gap: 6px; margin: 3px 6px 9px; font-size: 12px; color: var(--text-muted); }
  small { color: var(--text-muted); }
  label { cursor: pointer; }
</style>
