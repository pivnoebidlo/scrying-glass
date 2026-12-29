<script lang="ts">
  import { locale, t } from '../../renderer/lib/i18n.svelte';
  import type { RoomView } from '../../shared/lssRoom';
  import { roomCommandLabel } from './roomCommandLabel';
  import { sheetAccess } from './lssRoom';
  import LssAccount from './LssAccount.svelte';
  import RoomWindow from './RoomWindow.svelte';

  let { view, id }: { view: RoomView; id: string } = $props();
  const member = $derived(view.members.find(m => m.id === id));
  const received = $derived(view.activity?.roster.find(m => m.id === id)?.received);
  const last = $derived(view.activity?.events.find(e => e.kind === 'command' && e.member === id));
  const page = $derived(view.sheetWindows?.find(p => p.id === id));
  const needsAccess = $derived(view.write && member && !view.pending?.includes(id)
    && !sheetAccess(view, member).allowed.length && (!page || page.phase === 'loaded' || page.phase === 'failed'));
  const stamp = (at: number) => new Date(at).toLocaleString(locale.lang);
  let expanded = $state(false);
</script>

<details bind:open={expanded}>
  <summary>
    {t('dnd.diag.title')}
    {#if page?.phase === 'failed'}<span class="warn"> · {t('dnd.room.sheetFailed')}</span>
    {:else if page?.phase === 'retry'} · {t('dnd.room.sheetRetry')}{/if}
  </summary>
  {#if expanded}
    <div class="body">
      <div>{t('dnd.diag.updated')} · {received == null ? t('dnd.diag.none') : stamp(received)}</div>
      {#if last?.kind === 'command'}
        <div>{t('dnd.diag.command')} · {stamp(last.at)} · {roomCommandLabel(last.command)} ·
          <span class:warn={!['saved', 'unchanged', 'delayed'].includes(last.result)}>{t(`dnd.room.${last.result}`)}</span>
        </div>
      {/if}
      {#if view.status === 'live' && member}
        {#if view.write}
          <RoomWindow {view} {member} diagnostics inline />
        {:else}
          <div>{t('dnd.diag.reading')}</div>
        {/if}
      {/if}
    </div>
  {/if}
</details>
{#if view.status === 'live' && (needsAccess || (expanded && view.write && member))}
  <LssAccount sheets />
{/if}

<style>
  summary { cursor: pointer; margin-top: 6px; font-size: 12px; }
  .body { display: grid; gap: 8px; padding: 9px 0 3px; color: var(--text-muted); overflow-wrap: anywhere; }
  .warn { color: var(--danger); }
</style>
