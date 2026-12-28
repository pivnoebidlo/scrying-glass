<script lang="ts">
  import { peekEntry, peekEntryAt } from '../lib/entry/peek.svelte';
  import { tick } from 'svelte';
  import { ArrowUp, List, Search, Palette, X, Check } from '@lucide/svelte';
  import { THEMES, HIDDEN_THEMES, isTheme, type ThemeSetting } from '../../shared/vault';
  import { t } from '../lib/i18n.svelte';
  import type { provideNavigation, SheetLink } from '../lib/sheetnav.svelte';

  let { navigation, theme = 'auto' }: { navigation: ReturnType<typeof provideNavigation>; theme?: ThemeSetting } = $props();
  const storageKey = 'sg.phone.theme';
  let choice = $state<ThemeSetting | ''>('');
  try {
    const saved = localStorage.getItem(storageKey);
    if (isTheme(saved)) choice = saved;
  } catch { /* Storage may be disabled. */ }
  $effect(() => { document.documentElement.dataset['theme'] = choice || theme; });
  function choose(value: typeof choice) {
    choice = value;
    try { localStorage.setItem(storageKey, choice); } catch { /* Session only. */ }
    panel.close();
  }

  let panel: HTMLDialogElement;
  let input = $state<HTMLInputElement>();
  let mode = $state<'sections' | 'search' | 'theme' | null>(null);
  let query = $state('');
  const normalize = (s: string) => s.toLowerCase().replaceAll('ё', 'е').trim();
  const index = $derived(mode && mode !== 'theme' ? navigation.read?.() ?? [] : []);
  const term = $derived(normalize(query));
  const matches = $derived(index.filter(item => term
    ? normalize([item.label, item.value, item.keywords].join(' ')).includes(term)
    : !item.detail));
  const title = $derived(mode === 'theme' ? t('settings.theme') : mode === 'search' ? t('pl.page.find') : t('pl.page.sections'));

  async function open(next: NonNullable<typeof mode>) {
    query = '';
    mode = next;
    await tick();
    panel.showModal();
    if (next === 'search') input?.focus();
  }
  async function jump(item: SheetLink) {
    panel.close();
    if (item.itemId) return peekEntryAt(item.itemId, item.label);
    if (item.entry) return peekEntry(item.entry);
    item.activate?.();
    await tick();
    const target = Array.from(document.querySelectorAll<HTMLElement>('.sheet [data-jump]'))
      .find(el => el.dataset['jump'] === item.target);
    if (!target) return;
    const offset = Math.max(0, ...Array.from(document.querySelectorAll<HTMLElement>('main > .live, main > .lost'), el => el.offsetHeight));
    window.scrollBy(0, target.getBoundingClientRect().top - offset - 12);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      target.animate([{ backgroundColor: 'var(--accent-soft)' }, { backgroundColor: 'transparent' }], 1200);
  }
</script>

<nav>
  <button onclick={() => window.scrollTo(0, 0)}><ArrowUp size={19}/>{t('pl.page.top')}</button>
  <button onclick={() => open('sections')}><List size={19}/>{t('pl.page.sections')}</button>
  <button onclick={() => open('search')}><Search size={19}/>{t('pl.page.search')}</button>
  <button onclick={() => open('theme')}><Palette size={19}/>{t('settings.theme')}</button>
</nav>

<dialog class:search={mode === 'search'} bind:this={panel} aria-labelledby="menu-title" onclose={() => mode = null}>
  <div class="heading">
    <strong id="menu-title">{title}</strong>
    <button aria-label={t('app.close')} onclick={() => panel.close()}><X size={20}/></button>
  </div>
  {#if mode === 'search'}
    <input type="search" bind:this={input} bind:value={query} aria-label={title} placeholder={title} />
  {/if}
  {#key mode}
    <div class="results">
      {#if mode === 'theme'}
        <button onclick={() => choose('')}>{t('pl.page.gmTheme')}{#if !choice}<Check size={18}/>{/if}</button>
        {#each THEMES.filter(x => !HIDDEN_THEMES.includes(x)) as x (x)}
          <button onclick={() => choose(x)}>{t(`settings.theme.${x}`)}{#if choice === x}<Check size={18}/>{/if}</button>
        {/each}
      {:else}
        {#each matches as item}
          <button onclick={() => jump(item)}>
            <span>{item.label}</span>
            {#if item.value}<b>{item.value}</b>{/if}
          </button>
        {:else}
          <p role="status">{t('pl.page.emptySearch')}</p>
        {/each}
      {/if}
    </div>
  {/key}
</dialog>

<style>
  nav, dialog {
    width: min(100%, 760px);
    background: var(--bg-secondary);
    color: var(--text-normal);
    border: 1px solid var(--border);
    margin: auto auto 0;
    padding: 0 0 env(safe-area-inset-bottom);
  }
  nav {
    position: fixed;
    inset: auto 0 0;
    z-index: 5;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
  }
  button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: inherit;
    background: transparent;
    border: none;
    min-height: 46px;
    padding: 0 14px;
    font: inherit;
    cursor: pointer;
  }
  button:active, button:focus-visible { background: var(--accent-soft); }
  nav button { flex-direction: column; justify-content: center; gap: 3px; height: 56px; padding: 0; font-size: 12px; }
  dialog[open] {
    display: flex;
    flex-direction: column;
    max-height: 78dvh;
    border-radius: 18px 18px 0 0;
    overflow: hidden;
  }
  /* Keep the input above the virtual keyboard even when only the visual viewport shrinks. */
  dialog.search[open] { margin: 0 auto auto; border-radius: 0 0 18px 18px; padding-top: env(safe-area-inset-top); }
  dialog::backdrop { background: rgb(0 0 0 / 48%); }
  .heading { display: flex; align-items: center; justify-content: space-between; padding-left: 16px; }
  dialog input[type=search] { margin: 0 14px 10px; min-height: 44px; font-size: 16px; width: auto; }
  .results { overflow: auto; overscroll-behavior: contain; }
  .results button { width: 100%; text-align: left; border-top: 1px solid var(--border); overflow-wrap: anywhere; }
  b { max-width: 55%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
  p { text-align: center; color: var(--text-muted); }
</style>
