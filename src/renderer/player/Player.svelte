<!-- A player's page: the character, what happens to them in the fight, the last roll. The GM's app may be off or the
     phone may have slept: the page keeps trying until it is back. -->
<script lang="ts">
  import type { Component } from 'svelte';
  import { onMount } from 'svelte';
  import type { Card } from '../../shared/cards';
  import { afterReset, countUsed, hpShare, type PlayerAction, type PlayerRoll, type PlayerUsage, type PlayerView } from '../../shared/players';
  import InteractivePaper from '../lib/note/InteractivePaper.svelte';
  import PuzzlePanel from './PuzzlePanel.svelte';
  import { setNameIndex } from '../../shared/nameindex';
  import { registerPacks, sheetResources } from '../../systems/packs';
  import SheetConditions from '../lib/SheetConditions.svelte';
  import type { ConditionEdit } from '../../modules/initiative/conditions';
  import { phoneCombat } from './phoneCombat';
  import { systemOf } from '../../systems';
  import { sheetOf } from '../../systems/sheets';
  import { peekEntry } from '../lib/entry/peek.svelte';
  import { applyLang, t } from '../lib/i18n.svelte';
  import { sheetUsage } from '../lib/sheetusage.svelte';
  import EntrySheet from './EntrySheet.svelte';
  import SheetMenu from './SheetMenu.svelte';
  import { provideNavigation } from '../lib/sheetnav.svelte';
  import LastRoll from './LastRoll.svelte';
  import AdvancementEditor from './AdvancementEditor.svelte';
  import type { AdvancementChange } from '../../shared/advancement';

  const navigation = provideNavigation();
  const RETRY = 3000;
  const token = location.pathname.split('/')[2] ?? '';
  const api = (what: string) => `/api/${encodeURIComponent(token)}/${what}`;

  let view = $state.raw<PlayerView | null>(null);
  let Sheet = $state.raw<Component<{ card: Card<any>; localStats?: unknown; live?: PlayerView['lss'] }> | null>(null);
  let sheetFor = '';
  let lost = $state(false);
  let gone = $state(false);
  let source: EventSource | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;

  // A press shows at once; the answer of the core comes with the stream, and a refusal puts the truth back.
  async function act(action: PlayerAction, usage: PlayerUsage) {
    if (view) view = { ...view, usage };
    try {
      const res = await fetch(api('action'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
      if (!res.ok) await load();
    } catch {
      later();
    }
  }
  // A roll for the GM's log: lost with the connection, nothing here depends on it.
  async function tell(roll: PlayerRoll) {
    if (view?.relay) return;
    await fetch(api('action'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(roll) }).catch(() => undefined);
  }
  sheetUsage.host = {
    player: true,
    get playerTheme() { return sheetTheme; },
    get hpInHeader() { return headerHp; },
    async lss(nonce, command) {
      if (lost || gone || view?.relay || view?.lss?.controls?.nonce !== nonce) return 'unavailable';
      try {
        const response = await fetch(api('lss'), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nonce, command }),
        });
        if (response.ok) return (await response.json()).status;
      } catch {
        // The server might already have applied this command. Never repeat the POST.
        later();
      }
      return 'unknown';
    },
    get view() { return view?.relay === true; },
    used: () => view?.usage ?? {},
    set: (_card, key, used) => void act({ type: 'use', key, used }, { ...view?.usage, [key]: used }),
    count: (_card, key, limit, by) => void act({ type: 'count', key, by }, { ...view?.usage, [key]: countUsed(view?.usage[key] ?? 0, limit, by) }),
    get itemEntries() { return view?.itemEntries; },
    health() {
      const hp = view?.health;
      if (!hp || view?.relay || view?.lss) return;
      return { ...hp, rest: request => sendSheetAction(request), change: action => sendSheetAction(action) };
      async function sendSheetAction(action: import('../../shared/rest').RestRequest | import('../../shared/health').HealthAction) {
        if (lost || gone || view?.relay || view?.lss || !view?.health) return false;
        try {
          const response = await fetch(api('action'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
          if (!response.ok) await load();
          return response.ok;
        } catch { later(); return false; }
      }
    },
    async inventory(action) {
      try {
        return (await fetch(api('action'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) })).ok;
      } catch {
        later();
        return false;
      }
    },
    async inventorySuggestions(query) {
      const res = await fetch(api('inventory-suggestions') + '?q=' + encodeURIComponent(query));
      return res.ok ? await res.json() as string[] : [];
    },
    reset: (card, id) => void act({ type: 'reset', id }, afterReset(view?.usage ?? {}, sheetResources(card).resets[id] ?? [])),
  };

  async function apply(next: PlayerView) {
    registerPacks(next.pack ? [next.pack] : []);
    applyLang(next.lang);
    setNameIndex(next.entries);
    const key = `${next.card.system}|${next.card.kind}|${!!next.pack}`;
    if (key !== sheetFor) {
      sheetFor = key;
      Sheet = await sheetOf(next.card, !!next.pack);
    }
    view = next;
    document.title = next.card.name;
  }

  function later() {
    lost = true;
    if (!retry) retry = setTimeout(() => void load(), RETRY);
  }

  function listen() {
    source?.close();
    source = new EventSource(api('events'));
    source.onopen = () => (lost = false);
    source.onmessage = (e) => void apply(JSON.parse(e.data as string) as PlayerView);
    source.addEventListener('gone', () => {
      source?.close();
      gone = true;
    });
    source.onerror = () => {
      // Open again by itself unless the browser gave up.
      lost = true;
      if (source?.readyState === EventSource.CLOSED) later();
    };
  }

  async function load() {
    retry = null;
    try {
      const res = await fetch(api('view'));
      if (res.status === 404) {
        source?.close();
        gone = true;
        return;
      }
      if (!res.ok) return later();
      await apply((await res.json()) as PlayerView);
      lost = false;
      listen();
    } catch {
      later();
    }
  }

  async function changeCondition(edit: ConditionEdit) {
    if (lost || gone || view?.relay || view?.lss || !view?.sheetConditions) return false;
    try {
      const response = await fetch(api('action'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(edit) });
      if (!response.ok) await load();
      return response.ok;
    } catch { later(); return false; }
  }

  async function sendAdvancement(changes: AdvancementChange[]): Promise<boolean> {
    try {
      const res = await fetch(api('advancement'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes) });
      if (!res.ok) void load();
      return res.ok;
    } catch {
      later();
      return false;
    }
  }

  onMount(() => {
    void load();
    // A phone that slept: its stream may be dead without saying so.
    const wake = () => {
      if (document.visibilityState === 'visible' && !gone) void load();
    };
    document.addEventListener('visibilitychange', wake);
    return () => document.removeEventListener('visibilitychange', wake);
  });

  const sheetTheme = $derived(view?.pack?.sheetTheme ?? view?.sheetTheme);
  const { live, headerHp } = $derived(phoneCombat(view));
  const active = $derived(!view?.relay && !view?.lss ? view?.sheetConditions : undefined);
  const focusPrompt = $derived.by(() => {
    if (!view || !live?.focusChecks?.[0]) return;
    const rules = systemOf(view.card.system).tracker.concentration;
    return rules?.prompt(rules.dc(live.focusChecks[0], view.card.system));
  });
  const showFight = $derived(live && (focusPrompt || headerHp || live.turn || live.down || (!active && live.conditions.length) || live.round));

  // Haptic feedback when it becomes this player's turn.
  let prevTurn = false;
  $effect(() => {
    const turn = live?.turn ?? false;
    if (turn && !prevTurn && 'vibrate' in navigator) navigator.vibrate(200);
    prevTurn = turn;
  });
</script>

<main>
  {#if gone}
    <p class="center">{t('pl.page.gone')}</p>
  {:else if !view}
    <p class="center">{lost ? t('pl.page.lost') : t('pl.page.wait')}</p>
  {:else}
    {#if lost}<div class="lost" role="status">{t('pl.page.lost')}</div>{/if}
    {#if view.handout}
      {@const item = view.handout}
      {#key item.id}
        <section class="phone-handout">
          <InteractivePaper {item} submit={async (answer) => {
            if (lost) return false;
            const res = await fetch(api('action'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ type: 'reveal', id: item.id, answer }) });
            return res.ok;
          }} />
        </section>
      {/key}
    {/if}
    {#if !sheetTheme || view.portrait}
      <header class:portraitOnly={!!sheetTheme}>
        {#if view.portrait}<img src="{api('portrait')}?v={view.portrait}" alt="" />{/if}
        {#if !sheetTheme}<h1>{view.card.name}</h1>{/if}
      </header>
    {/if}
    {#if view.lss}
      <div class="source" class:stale={lost || view.lss.stale} role="status">
        {t(lost || view.lss.stale ? 'pl.page.lssStale' : view.lss.controls ? 'pl.page.lssEdit' : 'pl.page.lssLive')}
      </div>
    {/if}
    {#if view.advancement}
      <AdvancementEditor card={view.card} pack={view.pack} submission={view.advancement.submission} {token} {lost} send={sendAdvancement} />
    {/if}
    {#if live && showFight}
      <section class="live" class:turn={live.turn} class:down={live.down}>
        {#if live.turn}<strong class="now">{t('pl.page.turn')}</strong>{/if}
        {#if headerHp && live.hp !== null}
          <div class="hp">
            <span>{t('pl.page.hp')}</span>
            <b>{live.hp}{live.maxHp !== null ? ` / ${live.maxHp}` : ''}</b>
          </div>
          {#if live.maxHp}<div class="bar"><i style:width="{hpShare(live.hp, live.maxHp) * 100}%"></i></div>{/if}
        {/if}
        {#if live.down}<p>{t('pl.page.down')}</p>{/if}
        {#if !active && live.conditions.length && !(view.lss && focusPrompt)}<ul>{#each live.conditions as c (c)}<li>{#if view.conditions.includes(c)}<button onclick={() => peekEntry(c)}>{c}</button>{:else}{c}{/if}</li>{/each}</ul>{/if}
        {#if focusPrompt}<p role="status"><strong>{focusPrompt}</strong></p>{/if}
        {#if live.round}<small>{t('pl.page.round', { round: live.round })}</small>{/if}
      </section>
    {/if}
    {#if active}
      <SheetConditions system={view.card.system} {active} entries={view.conditions}
        change={lost ? undefined : changeCondition} />
    {/if}
    {#if view.puzzle}
      <PuzzlePanel grid={view.puzzle.grid} play={view.puzzle.play} onTap={(cell) => void act({ type: 'puzzle', cell }, view!.usage)} />
    {/if}
    {#if Sheet}<div class="sheet"><Sheet localStats={view.card.stats} card={view.lss ? { ...view.card, stats: view.lss.stats } : view.card} live={lost && view.lss ? { ...view.lss, controls: undefined } : view.lss} /></div>{/if}
    <SheetMenu {navigation} theme={view.theme} />
    <LastRoll send={(roll) => void tell(roll)} />
    <EntrySheet {api} />
  {/if}
</main>

<style>
  .phone-handout { height: min(81svh, 150vw); background: radial-gradient(ellipse at center,#423344,#17141f); padding:12px; border-radius:14px; margin-bottom:16px; }

  /* theme.css comes after this and is written for a window that does not scroll: these selectors must outweigh it. */
  :global(html:root) {
    height: auto;
    -webkit-text-size-adjust: 100%;
  }
  :global(html:root body) {
    height: auto;
    min-height: 100dvh;
    overflow: visible;
    font-size: 15px;
    user-select: text;
    -webkit-user-select: text;
  }
  main {
    max-width: 760px;
    margin: 0 auto;
    padding: 12px 16px calc(96px + env(safe-area-inset-bottom));
  }
  .center {
    margin-top: 40vh;
    color: var(--text-muted);
    text-align: center;
  }
  .source { color: var(--text-muted); margin: 0 0 10px; font-size: 13px; }
  .source.stale { color: var(--warning); }
  .lost {
    position: sticky;
    top: 0;
    z-index: 5;
    margin: -12px -16px 10px;
    padding: 6px 16px;
    background: var(--warning);
    color: #000000;
    text-align: center;
  }
  header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 10px;
  }
  header.portraitOnly { justify-content: center; }
  header img {
    width: 56px;
    height: 56px;
    flex: none;
    object-fit: cover;
    border-radius: 50%;
  }
  h1 {
    margin: 0;
    font-size: 22px;
    overflow-wrap: anywhere;
  }
  .live {
    position: sticky;
    top: 0;
    z-index: 4;
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 12px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: var(--radius-m);
    background: var(--bg-secondary);
  }
  .live.turn {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .live.down {
    border-color: var(--danger);
  }
  .now {
    color: var(--accent);
    font-size: 18px;
  }
  .hp {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .hp b {
    font-size: 20px;
  }
  .bar {
    height: 6px;
    border-radius: 3px;
    background: var(--bg-active);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.3s;
  }
  .down .bar i {
    background: var(--danger);
  }
  .live p {
    margin: 0;
    color: var(--danger);
  }
  .live ul {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .live li {
    padding: 1px 8px;
    border-radius: 10px;
    background: var(--accent-soft);
  }
  .live li button {
    padding: 0;
    border: none;
    background: none;
    text-decoration: underline dotted;
  }
  small {
    color: var(--text-muted);
  }
  .sheet {
    min-width: 0;
    overflow-wrap: break-word;
  }
</style>
