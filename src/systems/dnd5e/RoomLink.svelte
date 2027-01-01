<script lang="ts">
  import { bestiary } from '../../modules/bestiary/ui/cards.svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { store } from '../../renderer/lib/store.svelte';
  import type { Card } from '../../shared/cards';
  import { linkedId, roomChoices, type RoomCardAction } from '../../shared/lssRoom';
  import LabReturn from './LabReturn.svelte';
  import RoomConnect from './RoomConnect.svelte';
  import { room } from './roomStore';

  let { card }: { card: Card } = $props();
  const adventure = $derived(store.state.adventures.current);
  const active = $derived(adventure && $room?.adventure === adventure ? $room : undefined);
  const id = $derived(linkedId(card));
  const sourceId = $derived(card.links?.['lss']);
  const hero = $derived(active?.members.find(m => m.id === id));
  const choices = $derived(active ? roomChoices(card, active, bestiary.all) : []);
  let selected = $state('');
  const chosen = $derived(choices.find(m => m.id === (sourceId || selected)));
  let busy = $state(false);
  let error = $state<'dnd.room.cardError' | 'dnd.room.connectionError'>();
  const pending = $derived(!!active?.pending?.includes(id ?? chosen?.id ?? ''));

  async function connect(action: 'cancel' | 'enableHealth') {
    if (!active || busy) return;
    busy = true;
    error = undefined;
    try { await window.api.lssRoom(action); }
    catch { error = 'dnd.room.connectionError'; }
    finally { busy = false; }
  }

  async function change(action: Exclude<RoomCardAction['action'], 'create'>) {
    const member = action === 'link' ? chosen?.id : id;
    if (!active || !adventure || !member || busy || pending) return;
    busy = true;
    error = undefined;
    try {
      const result = await window.api.lssCard({ action, member, adventure, card: card.id });
      if (!result) error = 'dnd.room.cardError';
      else selected = '';
    } catch { error = 'dnd.room.cardError'; }
    finally { busy = false; }
  }
</script>

{#if active}
  <div class="room-link">
    {#if active.status === 'waiting'}
        {#if window.api.lssLabReturn}<LabReturn />{/if}
      {#if !window.api.lssLabReturn && (!id || card.roomPaused)}<span role="status">{t('dnd.room.waiting')}</span>{/if}
      <button class="btn" disabled={busy} onclick={() => connect('cancel')}>{t('dnd.room.cancel')}</button>
    {:else if active.status === 'live'}
      {#if !id}
        <strong>LSS</strong>
        {#if !active.members.length}
          <span>{t('dnd.room.empty')}</span>
        {:else if !choices.length}
          <span>{t(sourceId ? (active.members.some(m => m.id === sourceId) ? 'dnd.room.taken' : 'dnd.access.absent') : 'dnd.room.allLinked')}</span>
        {:else}
          {#if !sourceId}
            <select aria-label={t('dnd.room.pickMember')} bind:value={selected} disabled={busy}>
              <option value="">{t('dnd.room.pickMember')}</option>
              {#each choices as m (m.id)}
                <option value={m.id}>{m.name} · {m.id.slice(-6)}</option>
              {/each}
            </select>
          {/if}
          <button class="btn primary" disabled={!chosen || busy || pending} onclick={() => change('link')}>
            {t(card.roomDetached ? 'dnd.room.relink' : 'dnd.room.link')}{card.roomDetached && chosen ? ' · ' + chosen.name : ''}
          </button>
        {/if}
      {:else if hero && !card.roomPaused && !active.write}
        <button class="btn" disabled={busy || !!active.pending?.length} onclick={() => connect('enableHealth')}>{t('dnd.room.enableRoom')}</button>
      {/if}
      {#if active.code && !hero}
        <span title={t('dnd.room.join')}>{t('dnd.room.code')} <strong>{active.code}</strong></span>
      {/if}
    {:else if ['idle', 'denied', 'failed', 'storage'].includes(active.status)}
      <RoomConnect sheet />
      {#if active.status !== 'idle' && (!id || card.roomPaused)}<span role="status">{t(`dnd.room.${active.status}`)}</span>{/if}
    {:else if !id || card.roomPaused}
      <span role="status">LSS · {t(`dnd.room.${active.status}`)}</span>
    {/if}
    {#if id && active.status !== 'waiting'}
      {#if card.roomPaused || (active.status === 'live' && hero)}
        <button class="btn" disabled={busy || pending} onclick={() => change(card.roomPaused ? 'resume' : 'pause')}>
          {t(card.roomPaused ? 'dnd.room.resume' : 'dnd.room.pause')} · LSS
        </button>
      {/if}
      <button class="btn" disabled={busy || pending} title={t('dnd.room.unlinkHint')} onclick={() => change('unlink')}>{t('dnd.room.unlink')}</button>
    {/if}
    {#if error || active.commandError}<span role="alert">{t(error ?? 'dnd.room.noPermission')}</span>{/if}
  </div>
{/if}

<style>
  .room-link { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 10px 0; font-size: 13px; }
  .room-link:empty { display: none; }
  select { min-width: 0; max-width: 100%; }
  span { color: var(--text-muted); }
  strong { color: var(--accent); user-select: text; }
  [role="alert"] { color: var(--danger); }
</style>
