<script lang="ts">
  import { t } from '../../renderer/lib/i18n.svelte';
  import { store } from '../../renderer/lib/store.svelte';
  import { bestiary } from '../../modules/bestiary/ui/cards.svelte';
  import { currentSystem } from '../../shared/adventures';
  import { canLinkMember, linkedId, roomCandidate, type RoomCardAction } from '../../shared/lssRoom';
  import RoomWindow from './RoomWindow.svelte';
  import LabReturn from './LabReturn.svelte';
  import RoomConnect from './RoomConnect.svelte';
  import LssAccount from './LssAccount.svelte';
  import RoomActivity from './RoomActivity.svelte';
  import RoomCoins from './RoomCoins.svelte';
  import { room } from './roomStore';

  let { onopen }: { onopen: (ref: import('../../shared/cards').CardRef) => void } = $props();
  const adventure = $derived(store.state.adventures.current);
  const system = $derived(currentSystem(store.state.adventures));
  const cards = $derived(adventure ? bestiary.all.filter(c => roomCandidate(c, adventure!, system)) : []);
  let diagnostics = $state(false);
  let copied = $state('');
  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      copied = code;
      setTimeout(() => { if (copied === code) copied = ''; }, 1800);
    } catch { copied = 'failed'; }
  }
  let expanded = $state(true);
  let busy = $state(false);
  let error = $state(false);
  let selected = $state<Record<string, string>>({});
  const active = $derived($room && $room.adventure === adventure ? $room : undefined);

  const current = $derived(active?.members.filter(m => m.freshness === 'current'
    && cards.some(c => !c.roomPaused && linkedId(c) === m.id)) ?? []);
  const editable = $derived(current.filter(m => m.current != null && m.max != null && (m.damage || m.heal)));

  let memory = $state<{ pages: string; mib: number }>();
  const pages = $derived(active?.sheetWindows ?? []);
  const running = $derived(pages.filter(p => p.phase !== 'queued').length);
  const pageKey = $derived(JSON.stringify([adventure, pages.filter(p => p.phase !== 'queued').map(p => p.id)]));
  async function checkMemory() {
    const key = pageKey;
    memory = { pages: key, mib: await window.api.lssSheetMemory() };
  }
  async function change(action: RoomCardAction['action'], member: string, card?: string) {
    if (!adventure || busy) return;
    busy = true;
    error = false;
    try {
      const result = await window.api.lssCard({ action, member, adventure, card });
      if (!result) error = true;
      else {
        selected = {};
        if (action === 'create' || action === 'link') onopen(result);
      }
    } catch { error = true; }
    finally { busy = false; }
  }
</script>

{#if active}
  <section class="room">
    <div class="top">
      <button class="toggle" aria-expanded={expanded} onclick={() => expanded = !(expanded)}>
        <span class="dot" class:live={active.status === 'live'}></span>
        Long Story Short
        {#if active.status === 'live'}
          <span class="badge ok">{t('dnd.room.connected')} · {active.members.length}</span>
          <span class="badge" class:sync={active.write}>{t(active.write ? 'dnd.room.syncOn' : 'dnd.room.reading')}</span>
        {:else if active.status !== 'idle' && !expanded && !(active.status === 'waiting' && window.api.lssLabReturn)}
          <span>{t(`dnd.room.${active.status}`)}</span>
        {/if}
        <span class="faint">{expanded ? '▾' : '▸'}</span>
      </button>
      <button class="btn" title={t('dnd.room.importHint')} onclick={() => bestiary.accountImport = { importer: 'lss' }}>
        {t('dnd.room.import')}
      </button>
      {#if active.status === 'waiting'}
        {#if window.api.lssLabReturn}<LabReturn />{/if}
        <button class="btn" onclick={() => window.api.lssRoom('cancel')}>{t('dnd.room.cancel')}</button>
      {:else}
        {#if ['idle', 'failed', 'denied', 'storage'].includes(active.status)}
          <RoomConnect onstart={() => expanded = true} />
        {/if}
        {#if active.status === 'live'}
          <button class="btn" class:primary={!active.write} disabled={!!active.pending?.length} onclick={() => window.api.lssRoom(active?.write ? 'disableHealth' : 'enableHealth')}>
            {active.write ? t('dnd.room.readOnly') : t('dnd.room.enableHealth')}
          </button>
        {/if}
        {#if active.code || active.status === 'connecting' || active.status === 'storage'}
          <button class="btn" onclick={() => window.api.lssRoom('disconnect')}>{t('dnd.room.disconnect')}</button>
        {/if}
      {/if}
    </div>
    {#if expanded}
      {#if active.status !== 'live' && !(active.status === 'waiting' && window.api.lssLabReturn)}<div class="desc">{t(`dnd.room.${active.status}`)}</div>{/if}
      {#if active.status !== 'waiting'}<LssAccount sheets={!!active.write} />{/if}
      {#if active.commandError}<p role="alert">{t('dnd.room.noPermission')}</p>{/if}
      {#if active.status === 'live'}<div class="desc">{t(active.write ? 'dnd.room.healthInfo' : 'dnd.room.localHealth')} {t('dnd.room.localStats')}</div>{/if}
      <label class="auto-sheet">
        {t('dnd.smart.mode')}
        <select value={active.autoSheet === 'smart' ? 'smart' : active.autoSheet === false ? 'manual' : 'all'}
          disabled={!!active.pending?.length}
          onchange={e => window.api.lssRoom(e.currentTarget.value === 'smart' ? 'autoSheetSmart' : e.currentTarget.value === 'manual' ? 'autoSheetOff' : 'autoSheetOn')}>
          <option value="all">{t('dnd.smart.all')}</option>
          <option value="smart">{t('dnd.smart.smart')}</option>
          <option value="manual">{t('dnd.smart.manual')}</option>
        </select>
        {#if active.autoSheet === 'smart'}<span class="muted">{t('dnd.smart.hint')}</span>{/if}
      </label>
      {#if active.code}
        <div class="invite">{t('dnd.room.code')} <strong>{active.code}</strong>
          <button class="btn" onclick={() => active?.code && copyCode(active.code)}>{t(copied === active.code ? 'dnd.room.copied' : 'dnd.room.copy')}</button>
          {#if copied === 'failed'}<span role="alert">{t('dnd.room.copyFailed')}</span>{/if}
          <span class="muted">{t('dnd.room.join')}</span></div>
      {/if}
      {#if active.status === 'live' && !active.members.length}<p class="muted">{t('dnd.room.empty')}</p>{/if}
      {#if active.status === 'live' && active.members.length}
        <div class="actions usage">
          <span>{t('dnd.room.currentCount', { n: current.length, total: active.members.length })}</span>
          {#if active.write}<span>{t('dnd.room.editCount', { n: editable.length })}</span>{/if}
          {#if active.write || pages.length}
            <button class="btn" aria-expanded={diagnostics} onclick={() => diagnostics = !diagnostics}>{t('dnd.room.diagnostics')}</button>
          {/if}
        </div>
      {/if}
      {#if active.status === 'live' || active.activity?.events.length}
        <RoomActivity view={active} {cards} {onopen} />
      {/if}
      {#if pages.length && diagnostics}
        <div class="actions usage">
          <span>{t('dnd.room.sheetCount', { n: running, total: pages.length })}</span>
          <button class="btn" onclick={checkMemory}>{t('dnd.room.sheetMemory')}</button>
          {#if memory?.pages === pageKey}<span role="status">{t('dnd.room.sheetUsage', { n: memory.mib })}</span>{/if}
        </div>
      {/if}
      {#each active.members as m (m.id)}
        {@const linked = cards.filter(c => linkedId(c) === m.id)}
        {@const available = cards.filter(c => canLinkMember(c, m.id))}
        {@const detached = available.filter(c => c.roomDetached && c.links?.['lss'] === m.id)}
        {@const page = pages.find(p => p.id === m.id)}
        {@const ready = m.freshness === 'current' && m.current != null && m.max != null && (m.damage || m.heal)}
        {@const pending = active.pending?.includes(m.id)}
        <div class="member">
          <div class="stats">
            <strong>{m.name}</strong>
            {#if m.freshness !== 'current'}<span class="muted">{t(`dnd.room.${m.freshness}`)}</span>{/if}
            {#if m.level != null}<span>{t('dnd.room.level')} {m.level}</span>{/if}
            {#if m.current != null}<span>{t('dnd.room.hp')} {m.current}/{m.max ?? '—'}{m.temp ? ' +' + m.temp : ''}</span>{/if}
            {#if m.ac != null}<span>{t('dnd.room.ac')} {m.ac}</span>{/if}
          </div>
          {#if active.status === 'live' && active.write && ready && linked.some(c => !c.roomPaused)}
            <span class="badge ok">{t('dnd.room.sheetReady')}</span>
          {/if}
          {#if active.write && (page || !linked.length || linked.some(c => !c.roomPaused))}
            <RoomWindow view={active} member={m} {diagnostics} />
          {/if}
          {#each linked as c (c.ref.id)}
            <RoomCoins ref={c.ref} name={linked.length > 1 ? c.name : undefined} />
            <div class="actions">
              <span class="badge" class:ok={!c.roomPaused}>{t(c.roomPaused ? 'dnd.room.pauseLabel' : 'dnd.room.linked')}</span>
              <button class="btn" onclick={() => onopen(c.ref)}>{t('dnd.room.open')} · {c.name}</button>
              <button class="btn" disabled={busy || pending} onclick={() => change(c.roomPaused ? 'resume' : 'pause', m.id, c.ref.id)}>
                {c.roomPaused ? t('dnd.room.resume') : t('dnd.room.pause')}
              </button>
              <button class="btn" disabled={busy || pending} title={t('dnd.room.unlinkHint')} onclick={() => change('unlink', m.id, c.ref.id)}>{t('dnd.room.unlink')}</button>
            </div>
          {:else}
            <div class="actions">
              <span class="badge">{t('dnd.room.unlinked')}</span>
              {#if detached.length}<span class="desc">{t('dnd.room.detached')}</span>
              {:else if available.length}<span class="desc">{t('dnd.room.linkHint')}</span>{/if}
            </div>
            <div class="actions choices">
              {#if detached.length}
                {#each detached as c (c.ref.id)}
                  <button class="btn primary" disabled={busy} onclick={() => change('link', m.id, c.ref.id)}>{t('dnd.room.relink')} · {c.name}</button>
                {/each}
              {/if}
              {#if available.some(c => !c.roomDetached)}
                <select disabled={busy} aria-label={t('dnd.room.pick')} bind:value={selected[m.id]}>
                  <option value={undefined}>{t('dnd.room.pick')}</option>
                  {#each available.filter(c => !c.roomDetached) as c (c.ref.id)}<option value={c.ref.id}>{c.name} · {c.folder}</option>{/each}
                </select>
                <button class="btn" disabled={busy || !selected[m.id]} onclick={() => change('link', m.id, selected[m.id])}>{t('dnd.room.link')}</button>
              {/if}
              {#if !detached.length}
                <button class="btn" class:primary={!available.length} disabled={busy || m.freshness !== 'current'} onclick={() => change('create', m.id)}>{t('dnd.room.create')}</button>
              {/if}
            </div>
          {/each}
        </div>
      {/each}
      {#if error}<p role="alert">{t('dnd.room.cardError')}</p>{/if}
    {/if}
  </section>
{/if}

<style>
  .auto-sheet { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; }
  .usage { margin-top: 8px; color: var(--text-muted); }
  .room { margin: 0 0 14px; padding: 10px 14px; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: 9px; font-size: 13px; }
  .top, .member, .stats, .actions, .toggle { display: flex; flex-wrap: wrap; align-items: center; gap: 7px 10px; }
  .toggle { background: transparent; padding: 4px 0; border: 0; color: inherit; margin-right: auto; font-weight: 600; cursor: pointer; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--text-muted); }
  .live { background: var(--success); }
  .badge { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 12px; font-size: 12px; font-weight: 500; color: var(--text-muted); background: color-mix(in srgb, currentColor 10%, transparent); }
  .ok { color: var(--success); }
  .sync { color: var(--accent); }
  .desc { color: var(--text-muted); line-height: 1.45; }
  .choices { flex-basis: 100%; }
  .choices select { flex: 1 1 180px; }
  .invite, .desc { margin: 8px 0; }
  .invite { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .invite strong { color: var(--accent); user-select: all; letter-spacing: .08em; margin: 0 10px 0 4px; }
  .member { padding: 10px 0 4px; margin-top: 8px; border-top: 1px solid var(--border); justify-content: space-between; font-variant-numeric: tabular-nums; }
  .stats strong { color: var(--accent); overflow-wrap: anywhere; }
  select { max-width: min(230px, 100%); }
  .actions { min-width: 0; }
</style>
