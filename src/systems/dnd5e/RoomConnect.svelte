<script lang="ts">
  import { t } from '../../renderer/lib/i18n.svelte';

  let { sheet = false, onstart }: { sheet?: boolean; onstart?: () => void } = $props();
  let commands = $state(false);
  let busy = $state(false);
  let failed = $state(false);

  async function connect() {
    if (busy) return;
    busy = true;
    failed = false;
    onstart?.();
    try { await window.api.lssRoom(commands ? 'connectCommands' : 'connect'); }
    catch { failed = true; }
    finally { busy = false; }
  }
</script>

<div class="room-connect">
  <select bind:value={commands} disabled={busy} aria-label={t('dnd.auth.mode')}>
    <option value={false}>{t('dnd.room.reading')}</option>
    <option value={true}>{t('dnd.auth.commands')}</option>
  </select>
  <button class="btn primary" disabled={busy} onclick={connect}>{t(sheet ? 'dnd.room.connectSheet' : 'dnd.room.connect')}</button>
  {#if sheet && commands}<small>{t('dnd.auth.wholeRoom')}</small>{/if}
  {#if failed}<span role="alert">{t('dnd.room.connectionError')}</span>{/if}
</div>

<style>
  .room-connect { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
  select { max-width: 100%; }
  [role="alert"] { color: var(--danger); }
</style>
