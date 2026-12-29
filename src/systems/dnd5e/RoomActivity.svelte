<script lang="ts">
  import { onMount } from 'svelte';
  import { locale, t } from '../../renderer/lib/i18n.svelte';
  import type { CardRef, CardSummary } from '../../shared/cards';
  import { roomCommandLabel } from './roomCommandLabel';
  import { linkedId, type RoomEvent, type RoomView } from '../../shared/lssRoom';
  import { coldSheet, sheetAccess } from './lssRoom';

  let { view, cards, onopen }: {
    view: RoomView; cards: CardSummary[]; onopen: (ref: CardRef) => void;
  } = $props();
  let now = $state(Date.now());
  let issues = $state(false);
  onMount(() => {
    const timer = setInterval(() => now = Date.now(), 1000);
    return () => clearInterval(timer);
  });
  const relative = $derived(new Intl.RelativeTimeFormat(locale.lang, { style: 'short', numeric: 'auto' }));
  const time = $derived(new Intl.DateTimeFormat(locale.lang, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }));
  function ago(at: number) {
    const seconds = Math.max(0, Math.floor((now - at) / 1000));
    if (seconds < 60) return relative.format(-seconds, 'second');
    if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), 'minute');
    if (seconds < 86400) return relative.format(-Math.floor(seconds / 3600), 'hour');
    return relative.format(-Math.floor(seconds / 86400), 'day');
  }
  const rows = $derived.by(() => {
    const roster = new Map<string, { name: string; received?: number; card?: CardSummary }>();
    for (const m of view.activity?.roster ?? view.members) roster.set(m.id, { name: m.name, received: 'received' in m ? m.received : undefined });
    for (const card of cards) {
      const id = linkedId(card);
      if (id) roster.set(id, { name: card.name, ...roster.get(id), card });
    }
    return [...roster].map(([id, row]) => {
      const m = view.members.find(m => m.id === id);
      const paused = !!row.card?.roomPaused;
      const access = sheetAccess(view, m, paused);
      const commands = access.allowed.map(k => t(`dnd.access.${k}`)).join(', ');
      const status = paused ? t('dnd.room.pauseLabel') : view.status === 'retry' ? t('dnd.sync.retry')
        : view.status !== 'live' ? t(`dnd.room.${view.status}`) : !m ? t('dnd.sync.absent')
        : m.freshness === 'current' ? t('dnd.sync.current') : t(`dnd.room.${m.freshness}`);
      const mode = !row.card ? t('dnd.room.unlinked') : paused ? t('dnd.sync.local')
        : view.pending?.includes(id) ? t('dnd.room.pending') : commands ? t('dnd.sync.commands')
        : coldSheet(view, m) ? t('dnd.smart.onDemand') : !access.live ? '—' : t('dnd.room.reading');
      return { ...row, id, status, mode, commands, current: !!access.live, paused };
    });
  });
  const problem = (e: RoomEvent) => e.kind === 'interrupted' || e.kind === 'stale' ||
    (e.kind === 'command' && e.result !== 'saved' && e.result !== 'unchanged');
  const events = $derived(view.activity?.events ?? []);
  const visible = $derived(issues ? events.filter(problem) : events);
</script>

<section class="sync">
  <h4>{t('dnd.sync.title')}</h4>
  {#if rows.length}
    <div class="scroll">
      <table>
        <thead><tr>
          <th>{t('dnd.sync.hero')}</th><th>{t('dnd.sync.link')}</th>
          <th>{t('dnd.sync.access')}</th><th>{t('dnd.sync.received')}</th>
        </tr></thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr>
              <td>
                {#if row.card}
                  {@const ref = row.card.ref}
                  <button onclick={() => onopen(ref)} title={row.id}>{row.card.name}</button>
                  {#if row.card.name !== row.name}<small> · {row.name}</small>{/if}
                {:else}<span title={row.id}>{row.name}</span>{/if}
              </td>
              <td class:ok={row.current} class:warn={!row.current && !row.paused}>{row.status}</td>
              <td title={row.card ? row.commands : undefined}>{row.mode}</td>
              <td>{#if row.received != null}<time title={new Date(row.received).toLocaleString(locale.lang)}>{ago(row.received)}</time>{:else}—{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
  <details>
    <summary>{t('dnd.sync.log')} ({events.length})</summary>
    <div class="tools">
      <small>{t('dnd.sync.hint')}</small>
      <label><input type="checkbox" bind:checked={issues} /> {t('dnd.sync.issues')}</label>
    </div>
    <div class="history">
      {#each visible as event}
        <div class="event" class:warn={problem(event)}>
          <time>{time.format(event.at)}</time>
          <span>{#if 'name' in event}<b>{event.name}</b>{' · '}{/if}{event.kind === 'command' ? roomCommandLabel(event.command) : t(`dnd.sync.${event.kind}`)}</span>
          {#if event.kind === 'command'}<span class="result" class:ok={event.result === 'saved'}>{t(`dnd.room.${event.result}`)}</span>{/if}
        </div>
      {:else}
        <small>{t(issues ? 'dnd.sync.clear' : 'dnd.sync.empty')}</small>
      {/each}
    </div>
  </details>
</section>

<style>
  .sync { margin: 12px 0; border: 1px solid var(--border); border-radius: var(--radius-m); padding: 10px 12px; }
  h4 { margin: 0 0 6px; }
  .scroll, .history { overflow: auto; max-height: 235px; }
  table { width: 100%; border-collapse: collapse; text-align: left; }
  th, td { padding: 6px 12px 6px 0; border-bottom: 1px solid var(--border); }
  th, time, small { color: var(--text-muted); font-weight: normal; font-size: 12px; }
  time { white-space: nowrap; font-variant-numeric: tabular-nums; }
  button { color: var(--accent); background: transparent; padding: 0; border: 0; font: inherit; text-align: left; }
  button:hover { text-decoration: underline; }
  summary, button, label { cursor: pointer; }
  summary { padding-top: 9px; font-weight: 600; }
  .tools, .event, label { display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px 12px; }
  .tools { margin: 8px 0; justify-content: space-between; }
  label { align-items: center; gap: 5px; }
  .event { padding: 6px 0; border-top: 1px solid var(--border); overflow-wrap: anywhere; }
  .result { margin-left: auto; }
  .ok { color: var(--success); }
  .warn { color: var(--danger); }
</style>
