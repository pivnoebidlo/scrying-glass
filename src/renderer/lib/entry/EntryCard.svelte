<!-- Запись справочника: название, строка типа («3 уровень, воплощение»), поля, текст. Общая для окна мастера
     (onlink — щелчок по [[ссылке]]) и экрана игроков (players: вписывается в экран, размеры от экрана, без меток
     и источника). -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n.svelte';
  import '../note/fonts.css';
  import { COMMON_FIELDS, entryImage, entrySubtitle, fieldText, IMAGE_FIELD, isEntrySourceUrl, type Entry } from '../../../shared/compendium';
  import { assetUrl, thumb } from '../../../shared/vault';
  import { typeDef } from './types.svelte';
  import { entryHtml } from './markup';
  import { Dices } from '@lucide/svelte';
  import { diceText } from '../../../shared/dice';
  import { parseRange, parseRollTable, TABLE_TYPE, type TablePick } from '../../../shared/rolltable';
  import { rolls } from '../rolls.svelte';

  let { entry, players = false, onlink, path, actions }: { entry: Entry; players?: boolean; onlink?: (name: string) => void; path?: string; actions?: Snippet } = $props();

  // Свой тип у игроков приходит вместе с записью (entry.def), у мастера — из библиотеки.
  const def = $derived(entry.def ?? typeDef(entry.type));
  // Поля для показа: по описанию типа (кроме того, что уже в строке типа), у неизвестного типа — все.
  const IN_SUBTITLE: Record<string, string[]> = { spell: ['level', 'school', 'ritual', 'concentration'], item: ['category', 'rarity', 'attunement'], feat: ['category', 'prerequisite'], rule: ['category'] };
  const rows = $derived.by(() => {
    const skip = new Set([...(IN_SUBTITLE[entry.type] ?? []), 'tags', 'source', 'overrides', IMAGE_FIELD]);
    const known = def.fields.filter((f) => !skip.has(f.key) && !f.subtitle && entry.fields[f.key] !== undefined && entry.fields[f.key] !== '' && entry.fields[f.key] !== false);
    const extra = Object.keys(entry.fields).filter((k) => !skip.has(k) && !def.fields.some((f) => f.key === k) && !COMMON_FIELDS.some((f) => f.key === k));
    return [...known.map((f) => ({ title: f.title, value: fieldText(entry.fields[f.key]!) })), ...extra.map((k) => ({ title: k, value: fieldText(entry.fields[k]!) }))];
  });
  const html = $derived(entryHtml(entry.body));
  // Players get the full picture, the GM — a thumbnail.
  const image = $derived(entryImage(entry));
  let broken = $state(false);
  $effect(() => {
    void image;
    broken = false;
  });
  const aliases = $derived(Array.isArray(entry.fields['aliases']) ? (entry.fields['aliases'] as string[]) : []);
  const tags = $derived(Array.isArray(entry.fields['tags']) ? (entry.fields['tags'] as string[]) : []);
  const source = $derived(entry.fields['source']);
  const sourceUrl = $derived(isEntrySourceUrl(source) ? source : null);

  // На экране игроков длинная запись должна поместиться целиком: уменьшаем шрифт, пока текст не влезет.
  let el = $state<HTMLElement>();
  let fontScale = $state(1);
  $effect(() => {
    void html;
    void rows;
    const node = el;
    if (!players || !node) return;
    let k = 1;
    const fit = () => {
      k = 1;
      fontScale = 1;
      // Шаг за шагом вниз, но не мельче 45 % (дальше читать с экрана уже нельзя).
      requestAnimationFrame(function step() {
        if (node.scrollHeight > node.clientHeight + 1 && k > 0.45) {
          k -= 0.05;
          fontScale = k;
          requestAnimationFrame(step);
        }
      });
    };
    fit();
    document.fonts?.ready.then(fit);
  });

  // A roll table: a button to roll it (the result goes to the roll log). `path` — where the entry is, for the log.
  const table = $derived(entry.type === TABLE_TYPE && !players ? parseRollTable(entry.body, fieldText(entry.fields['roll'] ?? '')) : null);
  const roll = (pick?: TablePick) => table && rolls.table({ title: entry.title, ...(path ? { path } : {}), table }, undefined, pick);

  // The players rolled on their own dice: the GM types the number (or clicks the row) instead of looking it up.
  let rowIn = $state('');
  let colIn = $state('');
  function rolled(e: SubmitEvent) {
    e.preventDefault();
    const row = Number(rowIn.trim());
    const col = Number(colIn.trim());
    if (!rowIn.trim() || !Number.isInteger(row) || (table?.cols && (!colIn.trim() || !Number.isInteger(col)))) return;
    roll(table?.cols ? { row, col } : { row });
    rowIn = colIn = '';
  }
  // The roll table is the first table of the text: its rows (and a grid's cells) pick a result by a click.
  let bodyEl = $state<HTMLElement>();
  const picking = () => (table ? (bodyEl?.querySelector('table') ?? null) : null);
  $effect(() => {
    void html;
    picking()?.classList.add('pick', ...(table?.cols ? ['grid'] : []));
  });
  function pickCell(cell: HTMLTableCellElement): TablePick | null {
    if (!table || cell.tagName !== 'TD' || cell.closest('table') !== picking()) return null;
    const range = parseRange(cell.parentElement?.firstElementChild?.textContent ?? '');
    if (!range) return null;
    if (!table.cols) return { row: range.from };
    const col = table.cols[cell.cellIndex - 1];
    return col ? { row: range.from, col: col.from } : null;
  }

  function click(e: MouseEvent) {
    const a = (e.target as HTMLElement).closest('a.wikilink') as HTMLElement | null;
    if (!a) {
      const cell = (e.target as HTMLElement).closest('td');
      const pick = cell && pickCell(cell);
      if (pick) roll(pick);
      return;
    }
    if (!onlink) return;
    e.preventDefault();
    onlink(a.dataset['link'] ?? '');
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<article class="entry" class:players onclick={click} bind:this={el} style:--k={fontScale}>
  <header>
    <div class="title">
      <h1>{entry.title}</h1>
      {#if table}
        <form class="rolled" onsubmit={rolled} title={t('lib.rolledHint')}>
          <span>{t('lib.rolled')}</span>
          <input type="text" inputmode="numeric" bind:value={rowIn} placeholder={diceText(table.rowDice)} />
          {#if table.cols}<span>×</span><input type="text" inputmode="numeric" bind:value={colIn} placeholder={table.colDice ? diceText(table.colDice) : ''} />{/if}
          <button type="submit" hidden aria-hidden="true"></button>
        </form>
        <button class="btn" onclick={() => roll()}><Dices size={14} /> {t('lib.rollTable')}</button>
      {/if}
      {#if !players}{@render actions?.()}{/if}
    </div>
    <div class="sub">{entrySubtitle(entry, def)}</div>
    {#if aliases.length && !players}<div class="aka">{t('lib.alsoKnown', { names: aliases.join(', ') })}</div>{/if}
  </header>
  {#if image && !broken}
    <img class="pic" src={players ? assetUrl(image) : thumb(assetUrl(image), 260)} alt="" onerror={() => (broken = true)} />
  {/if}
  {#if rows.length}
    <dl>
      {#each rows as r (r.title)}<div><dt>{r.title}</dt><dd>{r.value}</dd></div>{/each}
    </dl>
  {/if}
  <!-- Текст экранирован в entryHtml. -->
  <div class="body" bind:this={bodyEl} title={table ? t('lib.pickHint') : undefined}>{@html html}</div>
  {#if !players && (tags.length || source)}
    <footer>
      {#each tags as t (t)}<span class="tag">{t}</span>{/each}
      {#if sourceUrl}
        <button type="button" class="source source-link" title={sourceUrl} onclick={() => window.api.openEntrySource(sourceUrl)}>
          {t('lib.openEntrySource')}
        </button>
      {:else if source}
        <span class="source">{fieldText(source)}</span>
      {/if}
    </footer>
  {/if}
</article>

<style>
  .entry {
    line-height: 1.5;
  }
  header {
    margin-bottom: 10px;
    padding-bottom: 8px;
    border-bottom: 2px solid color-mix(in srgb, var(--accent) 60%, transparent);
  }
  h1 {
    margin: 0;
    font-size: 22px;
  }
  .title {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .rolled {
    display: flex;
    flex: none;
    align-items: center;
    gap: 4px;
    margin-left: auto;
    color: var(--text-muted);
    font-size: 12px;
  }
  .rolled input {
    width: 44px;
    text-align: center;
  }
  .body :global(table.pick td) {
    cursor: pointer;
  }
  .body :global(table.pick:not(.grid) tr:hover td),
  .body :global(table.pick.grid td:not(:first-child):hover) {
    background: var(--bg-hover);
  }
  .sub {
    color: var(--text-muted);
    font-style: italic;
  }
  .aka {
    color: var(--text-faint);
    font-size: 12px;
  }
  dl {
    margin: 0 0 10px;
  }
  .pic {
    float: right;
    max-width: 45%;
    max-height: 260px;
    margin: 0 0 8px 12px;
    border-radius: var(--radius-s);
    object-fit: contain;
  }
  dl div {
    display: flex;
    gap: 6px;
  }
  dt {
    font-weight: 600;
  }
  dt::after {
    content: ':';
  }
  dd {
    margin: 0;
  }
  .body :global(p) {
    margin: 0 0 0.6em;
  }
  .body :global(h2),
  .body :global(h3),
  .body :global(h4) {
    margin: 0.8em 0 0.3em;
    font-size: 1.05em;
  }
  .body :global(table) {
    margin: 0.4em 0 0.8em;
    border-collapse: collapse;
  }
  .body :global(th),
  .body :global(td) {
    padding: 2px 10px 2px 0;
    vertical-align: top;
    border-bottom: 1px solid var(--border);
    text-align: left;
  }
  .body :global(blockquote) {
    margin: 0 0 0.6em;
    padding-left: 10px;
    border-left: 3px solid var(--border);
    color: var(--text-muted);
  }
  .body :global(a.wikilink) {
    color: var(--accent);
    text-decoration: underline dotted;
    cursor: pointer;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 12px;
    font-size: 12px;
  }
  .tag {
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--bg-active);
  }
  .source {
    overflow-wrap: anywhere;
    margin-left: auto;
    color: var(--text-faint);
  }
  .source-link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  /* Экран игроков: лист старой бумаги по центру, размеры от экрана. */
  .entry.players {
    max-width: 70cqmin;
    max-height: 88cqh;
    overflow: hidden;
    padding: 3.5cqmin 4cqmin;
    border-radius: 0.8cqmin;
    background: radial-gradient(ellipse at 50% 40%, #f1e4c6 55%, #d9c193);
    box-shadow: 0 1.5cqmin 4cqmin rgba(0, 0, 0, 0.7);
    color: #2b1d10;
    font-family: 'Cormorant Garamond', Georgia, serif;
    font-size: calc(2.3cqmin * var(--k, 1));
    --accent: #7a1a12;
    --text-muted: #5a4630;
    --border: rgba(90, 60, 30, 0.35);
  }
  .players .pic {
    max-height: 40cqh;
    margin: 0 0 1.5cqmin 2cqmin;
    border-radius: 0.5cqmin;
    box-shadow: 0 0.3cqmin 1cqmin rgba(0, 0, 0, 0.35);
  }
  .players h1 {
    font-family: 'Old Standard TT', Georgia, serif;
    font-size: 1.75em;
  }
  .players header {
    margin-bottom: 1.5cqmin;
    padding-bottom: 1cqmin;
  }
  .players .body :global(a.wikilink) {
    color: inherit;
    text-decoration: none;
    font-style: italic;
  }
</style>
