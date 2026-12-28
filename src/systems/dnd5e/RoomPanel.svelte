<script lang="ts">
  import { t } from '../../renderer/lib/i18n.svelte';
  import { store } from '../../renderer/lib/store.svelte';
  import { bestiary } from '../../modules/bestiary/ui/cards.svelte';
  import { currentSystem } from '../../shared/adventures';
  import { linkedId, roomCandidate, type RoomCardAction, type SheetWindowAction } from '../../shared/lssRoom';
  import RoomCoins from './RoomCoins.svelte';
  import { room } from './roomStore';

  let { onopen }: { onopen: (ref: import('../../shared/cards').CardRef) => void } = $props();
  const adventure = $derived(store.state.adventures.current);
  const system = $derived(currentSystem(store.state.adventures));
  const cards = $derived(adventure ? bestiary.all.filter(c => roomCandidate(c, adventure!, system)) : []);
  const available = $derived(cards.filter(c => !linkedId(c)));
  let expanded = $state<boolean>();
  let busy = $state(false);
  let error = $state(false);
  let selected = $state<Record<string, string>>({});
  const active = $derived($room && $room.adventure === adventure ? $room : undefined);

  let sheetError = $state<string>();
  let opening = $state<string>();
  let memory = $state<{ pages: string; mib: number }>();
  const pages = $derived(active?.sheetWindows ?? []);
  const running = $derived(pages.filter(p => p.phase !== 'queued').length);
  const pageKey = $derived(JSON.stringify([adventure, pages.filter(p => p.phase !== 'queued').map(p => p.id)]));
  async function checkMemory() {
    const key = pageKey;
    memory = { pages: key, mib: await window.api.lssSheetMemory() };
  }
  async function sheet(id: string, action: SheetWindowAction | 'login') {
    if (opening) return;
    opening = id;
    sheetError = undefined;
    try {
      if (action === 'login') {
        const account = await window.api.signInImporter('lss');
        if (!account?.signedIn || !pages.some(p => p.id === id && !p.hidden)) return;
        action = 'reload';
      }
      if (!await window.api.lssSheetWindow(id, action)) sheetError = id;
    } catch { sheetError = id; }
    finally { opening = undefined; }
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
      <button class="toggle" aria-expanded={expanded ?? active.status !== 'idle'} onclick={() => expanded = !(expanded ?? active.status !== 'idle')}>
        <span class="dot" class:live={active.status === 'live'}></span>
        Long Story Short
        {#if active.status === 'live'}
          <span class="badge ok">{t('dnd.room.connected')} · {active.members.length}</span>
          <span class="badge" class:sync={active.write}>{t(active.write ? 'dnd.room.syncOn' : 'dnd.room.reading')}</span>
        {:else if active.status !== 'idle' && !(expanded ?? true)}
          <span>{t(`dnd.room.${active.status}`)}</span>
        {/if}
        <span class="faint">{(expanded ?? active.status !== 'idle') ? '▾' : '▸'}</span>
      </button>
      {#if active.status === 'waiting'}
        <button class="btn" onclick={() => window.api.lssRoom('cancel')}>{t('dnd.room.cancel')}</button>
      {:else}
        {#if ['idle', 'failed', 'denied', 'storage'].includes(active.status)}
          <button class="btn" onclick={() => { expanded = true; void window.api.lssRoom('connect'); }}>{t('dnd.room.connect')}</button>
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
    {#if expanded ?? active.status !== 'idle'}
      {#if active.status !== 'live'}<div class="desc">{t(`dnd.room.${active.status}`)}</div>{/if}
      {#if active.commandError}<p role="alert">{t('dnd.room.noPermission')}</p>{/if}
      {#if active.status === 'live'}<div class="desc">{t(active.write ? 'dnd.room.healthInfo' : 'dnd.room.localHealth')} {t('dnd.room.localStats')}</div>{/if}
      {#if active.code}
        <div class="invite">{t('dnd.room.code')} <strong>{active.code}</strong> <span class="muted">{t('dnd.room.join')}</span></div>
      {/if}
      {#if active.status === 'live' && !active.members.length}<p class="muted">{t('dnd.room.empty')}</p>{/if}
      {#if active.write}
        <label class="auto-sheet">
          <input type="checkbox" checked={active.autoSheet}
            onchange={e => window.api.lssRoom(e.currentTarget.checked ? 'autoSheetOn' : 'autoSheetOff')} />
          {t('dnd.room.autoSheet')}
        </label>
      {/if}
      {#if pages.length}
        <div class="actions usage">
          <span>{t('dnd.room.sheetCount', { n: running, total: pages.length })}</span>
          <button class="btn" onclick={checkMemory}>{t('dnd.room.sheetMemory')}</button>
          {#if memory?.pages === pageKey}<span role="status">{t('dnd.room.sheetUsage', { n: memory.mib })}</span>{/if}
        </div>
      {/if}
      {#each active.members as m (m.id)}
        {@const linked = cards.filter(c => linkedId(c) === m.id)}
        {@const page = pages.find(p => p.id === m.id)}
        {@const ready = m.freshness === 'current' && (m.damage || m.heal)}
        {@const pending = active.pending?.includes(m.id)}
        <div class="member">
          <div class="stats">
            <strong>{m.name}</strong>
            {#if active.write && !page && (!linked.length || linked.some(c => !c.roomPaused)) && /^[a-f0-9]{24}$/i.test(m.id)}
              <button class="btn" disabled={!!opening} onclick={() => sheet(m.id, 'open')}>{t('dnd.room.sheetOpen')}</button>
            {/if}
            {#if m.freshness !== 'current'}<span class="muted">{t(`dnd.room.${m.freshness}`)}</span>{/if}
            {#if m.level != null}<span>{t('dnd.room.level')} {m.level}</span>{/if}
            {#if m.current != null}<span>{t('dnd.room.hp')} {m.current}/{m.max ?? '—'}{m.temp ? ' +' + m.temp : ''}</span>{/if}
            {#if m.ac != null}<span>{t('dnd.room.ac')} {m.ac}</span>{/if}
          </div>
          {#if page}
            <div class="actions page">
              <span class="badge" class:ok={ready && page.phase === 'loaded'} class:warn={page.phase === 'failed'}>
                {#if page.phase === 'queued'}{t('dnd.room.sheetQueue')}
                {:else if page.phase === 'retry'}{t('dnd.room.sheetRetry')}
                {:else if page.phase === 'failed'}{t('dnd.room.sheetFailed')}
                {:else if page.phase !== 'loaded'}{t('dnd.room.connecting')}
                {:else}{t(page.hidden ? 'dnd.room.sheetHidden' : 'dnd.room.sheetVisible')}{/if}
              </span>
              {#if page.phase === 'loaded' && ready}
                <span class="muted">{t('dnd.room.sheetReady')}</span>
              {:else if page.phase === 'loaded' && !pending}
                <span class="muted">{t(m.freshness === 'current' ? 'dnd.room.sheetAccess' : 'dnd.room.updating')}</span>
                <button class="btn" disabled={!!opening} onclick={() => sheet(m.id, 'login')}>{t('dnd.room.sheetLogin')}</button>
              {/if}
              {#if page.phase !== 'queued'}
                <button class="btn" disabled={!!opening} onclick={() => sheet(m.id, page.hidden ? 'show' : 'hide')}>
                  {t(page.hidden ? 'dnd.room.sheetShow' : 'dnd.room.sheetHide')}
                </button>
                {#if !ready || page.phase === 'failed' || page.phase === 'retry'}
                  <button class="btn" disabled={!!opening || pending} onclick={() => sheet(m.id, 'reload')}>{t('dnd.room.sheetReload')}</button>
                {/if}
              {/if}
              <button class="btn" disabled={!!opening || pending} onclick={() => sheet(m.id, 'close')}>{t('dnd.room.sheetClose')}</button>
            </div>
          {/if}
          {#if sheetError === m.id}<p role="alert">{t('dnd.room.sheetFailed')}</p>{/if}
          {#each linked as c (c.ref.id)}
            <RoomCoins ref={c.ref} name={linked.length > 1 ? c.name : undefined} />
            <div class="actions">
              <span class="badge" class:ok={!c.roomPaused}>{t(c.roomPaused ? 'dnd.room.pauseLabel' : 'dnd.room.linked')}</span>
              <button class="btn" onclick={() => onopen(c.ref)}>{t('dnd.room.open')} · {c.name}</button>
              <button class="btn" disabled={busy} onclick={() => change(c.roomPaused ? 'resume' : 'pause', m.id, c.ref.id)}>
                {c.roomPaused ? t('dnd.room.resume') : t('dnd.room.pause')}
              </button>
              {#if c.roomCharacter}<button class="btn" disabled={busy} onclick={() => change('unlink', m.id, c.ref.id)}>{t('dnd.room.unlink')}</button>{/if}
            </div>
          {:else}
            <div class="actions">
              <span class="badge">{t('dnd.room.unlinked')}</span>
              {#if available.length}<span class="desc">{t('dnd.room.linkHint')}</span>{/if}
            </div>
            <div class="actions choices">
              {#if available.length}
                <select disabled={busy} aria-label={t('dnd.room.pick')} bind:value={selected[m.id]}>
                  <option value={undefined}>{t('dnd.room.pick')}</option>
                  {#each available as c (c.ref.id)}<option value={c.ref.id}>{c.name} · {c.folder}</option>{/each}
                </select>
                <button class="btn" disabled={busy || !selected[m.id]} onclick={() => change('link', m.id, selected[m.id])}>{t('dnd.room.link')}</button>
              {/if}
              <button class="btn" class:primary={!available.length} disabled={busy || m.freshness !== 'current'} onclick={() => change('create', m.id)}>{t('dnd.room.create')}</button>
            </div>
          {/each}
        </div>
      {/each}
      {#if error}<p role="alert">{t('dnd.room.cardError')}</p>{/if}
    {/if}
  </section>
{/if}

<style>
  .auto-sheet { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
  .usage { margin-top: 8px; color: var(--text-muted); }
  .page { flex-basis: 100%; order: 2; }
  .badge.warn { color: var(--danger); }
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
  .invite strong { color: var(--accent); user-select: all; letter-spacing: .08em; margin: 0 10px 0 4px; }
  .member { padding: 10px 0 4px; margin-top: 8px; border-top: 1px solid var(--border); justify-content: space-between; font-variant-numeric: tabular-nums; }
  .stats strong { color: var(--accent); overflow-wrap: anywhere; }
  select { max-width: min(230px, 100%); }
  .actions { min-width: 0; }
</style>
