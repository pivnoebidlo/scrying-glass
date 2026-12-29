<script lang="ts">
  import { t } from '../../renderer/lib/i18n.svelte';
  import type { RoomMember, RoomView, SheetWindowAction } from '../../shared/lssRoom';
  import { sheetAccess } from './lssRoom';

  let { view, member, diagnostics, inline = false }: {
    view: RoomView; member: RoomMember; diagnostics: boolean; inline?: boolean;
  } = $props();
  const smart = $derived(view.onDemand?.includes(member.id));
  const page = $derived(view.sheetWindows?.find(p => p.id === member.id));
  const access = $derived(sheetAccess(view, member));
  const hp = $derived(access.commands.damage || access.commands.heal);
  const pending = $derived(!!view.pending?.includes(member.id));
  let busy = $state(false);
  let failed = $state(false);
  async function act(action: SheetWindowAction) {
    if (busy || (pending && (action === 'close' || action === 'reload'))) return;
    busy = true;
    failed = false;
    try { failed = !await window.api.lssSheetWindow(member.id, action); }
    catch { failed = true; }
    finally { busy = false; }
  }
</script>

{#if view.status === 'live' && view.write && (page || /^[a-f0-9]{24}$/i.test(member.id))}
  {#if !page || diagnostics || !hp || page.phase === 'retry' || page.phase === 'failed' || failed}
    <div class="window" class:row={!!page && !inline}>
      {#if !page}
        {#if inline}<span>{t(smart ? 'dnd.smart.onDemand' : view.autoSheet === false ? 'dnd.diag.manual' : 'dnd.diag.closed')}</span>{/if}
        {#if inline && smart}
          <button class="btn" disabled={busy || pending} onclick={() => act('prepare')}>{t('dnd.smart.prepare')}</button>
        {/if}
        <button class="btn" disabled={busy} onclick={() => act('open')}>{t('dnd.room.sheetOpen')}</button>
      {:else}
        <span class:warn={page.phase === 'failed'}>
          {#if page.phase === 'queued'}{t('dnd.room.sheetQueue')}
          {:else if page.phase === 'retry'}{t('dnd.room.sheetRetry')}
          {:else if page.phase === 'failed'}{t('dnd.room.sheetFailed')}
          {:else if page.phase !== 'loaded'}{t('dnd.room.connecting')}
          {:else}{t(page.hidden ? 'dnd.room.sheetHidden' : 'dnd.room.sheetVisible')}{/if}
        </span>
        {#if page.phase === 'loaded' && !hp && !pending}
          <span>{t(!access.live ? 'dnd.room.updating' : access.allowed.length ? 'dnd.diag.noHp' : 'dnd.room.sheetAccess')}</span>
        {/if}
        {#if page.phase !== 'queued'}
          <button class="btn" disabled={busy} onclick={() => act(page?.hidden ? 'show' : 'hide')}>
            {t(page.hidden ? 'dnd.room.sheetShow' : 'dnd.room.sheetHide')}
          </button>
          {#if diagnostics || !hp || page.phase === 'failed' || page.phase === 'retry'}
            <button class="btn" disabled={busy || pending || page.phase === 'loading'} onclick={() => act('reload')}>{t('dnd.room.sheetReload')}</button>
          {/if}
        {/if}
        <button class="btn" disabled={busy || pending} onclick={() => act('close')}>{t('dnd.room.sheetClose')}</button>
      {/if}
      {#if failed}<span role="alert" class="warn">{t('dnd.diag.failed')}</span>{/if}
    </div>
  {/if}
{/if}

<style>
  .window { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 10px; color: var(--text-muted); }
  .row { flex-basis: 100%; order: 2; }
  .warn { color: var(--danger); }
</style>
