<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import type { AccountStatus } from '../importer';

  let { sheets = false }: { sheets?: boolean } = $props();
  let account = $state<AccountStatus | null>();
  let busy = $state(false);
  let failed = $state(false);
  let checked = $state(false);
  let request = 0;

  // A passive refresh reads the local session only. Contact LSS on explicit request.
  async function refresh() {
    if (busy) return;
    const seq = ++request;
    try {
      const session = await window.api.importerAccount('lss', true);
      if (seq !== request) return;
      account = session;
      checked = false;
      failed = false;
    } catch { if (seq === request) failed = true; }
  }
  onMount(() => { void refresh(); });

  async function access() {
    if (busy) return;
    ++request;
    busy = true;
    failed = false;
    try {
      account = account?.signedIn ? await window.api.importerAccount('lss') : await window.api.signInImporter('lss');
      checked = true;
    } catch { failed = true; }
    finally { busy = false; }
  }
</script>

<svelte:window onfocus={refresh} />
<div class="account">
  <strong>{t('dnd.auth.account')}</strong>
  <span role="status">
    {#if busy}{t('dnd.auth.wait')}
    {:else if failed}{t('dnd.room.connectionError')}
    {:else if checked && account?.signedIn && !account.verified}{t('dnd.auth.unverified')}
    {:else if account?.signedIn}
      {account.name ? t('best.lssAs', { name: account.name }) : t(checked ? 'best.lssIn' : 'dnd.auth.saved')}
    {:else if account !== undefined}{t('dnd.auth.out')}{/if}
  </span>
  <button class="btn" disabled={busy || (account === undefined && !failed)} onclick={access}>
    {t(account?.signedIn ? 'dnd.auth.check' : 'dnd.room.sheetLogin')}
  </button>
  <span>{t(sheets ? 'dnd.auth.edit' : 'dnd.auth.purpose')}</span>
</div>

<style>
  .account { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 10px; padding: 8px 0; font-size: 13px; }
  span { color: var(--text-muted); overflow-wrap: anywhere; }
</style>
