<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../renderer/lib/i18n.svelte';
  import { sheetHost } from '../renderer/lib/sheetusage.svelte';
  import type { SystemPack } from '../shared/syspack';
  import { baseTheme, themeFits } from '../shared/sheetTheme';
  import { sheetLibrary, sheetStyleFor } from './pack/sheetPreference.svelte';
  import ThemeControls from './pack/ThemeControls.svelte';
  import './pack/sheetTheme.css';

  let { name, system, pack, draft = false, children }: {
    name: string;
    system: string;
    pack?: SystemPack;
    draft?: boolean;
    children: Snippet;
  } = $props();

  const hostOf = sheetHost();
  const host = $derived(draft ? null : hostOf());
  const style = $derived(sheetStyleFor(system, pack?.sheetTheme, host, draft));
  const selected = $derived(style.selected);
  const theme = $derived(style.theme);
  function chooseStyle(selected: string) {
    const custom = sheetLibrary.choices[system]?.custom ?? (selected === 'custom' ? theme ?? baseTheme : undefined);
    sheetLibrary.save?.(system, { selected, custom });
  }
</script>

{#if !draft && !host?.view && !host?.player && sheetLibrary.save}
  <div class="theme-choice">
    <label>
    {t('pack.sheetStyle')}
    <select value={selected} onchange={e => chooseStyle(e.currentTarget.value)}>
      <option value="pack">{pack?.sheetTheme ? t('pack.packStyle') : t('pack.plainStyle')}</option>
      {#if pack?.sheetTheme || selected === 'plain'}<option value="plain">{t('pack.plainStyle')}</option>{/if}
      {#each sheetLibrary.themes.filter(item => themeFits(item.systems, system)) as item (item.id)}
        <option value={'addon:' + item.id}>{item.title}</option>
      {/each}
      <option value="custom">{t('pack.custom')}</option>
    </select>
    </label>
    {#if sheetLibrary.browse}
      <button class="btn" onclick={() => sheetLibrary.browse?.(system)}>{t('repo.whatThemes')}</button>
    {/if}
  </div>
  {#if selected === 'custom' && theme}
    <ThemeControls {pack} {theme} change={custom => sheetLibrary.save?.(system, { selected, custom })} />
  {/if}
{/if}
<article class="sheet" class:sheet-themed={!!theme} class:pack-themed={!!theme && !!pack} class:native-sheet={!pack}
  style:--paper={theme?.paper} style:--ink={theme?.ink} style:--trim={theme?.trim}
  style:--glow={theme?.glow} style:--sheet-accent={theme?.accent}
  style:--heading={theme?.font === 'serif' ? 'Georgia, serif' : 'system-ui, sans-serif'}>
  {#if theme}
    <header class="sigil">
      {#if theme.outline || theme.fill}
        <svg aria-hidden="true" viewBox="0 0 100 48" width="92" height="44">
          {#if theme.outline}<path d={theme.outline} fill="none" stroke="currentColor"/>{/if}
          {#if theme.fill}<path d={theme.fill} fill={theme.accent}/>{/if}
        </svg>
      {/if}
      {#if host?.player}<h1>{name}</h1>{:else}<strong>{name}</strong>{/if}
    </header>
  {/if}
  {@render children()}
</article>

<style>
  .sheet {
    max-width: 760px;
    line-height: 1.45;
    user-select: text;
  }
  .native-sheet { max-width: 820px; line-height: 1.5; }
  .theme-choice {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    max-width: 760px;
    gap: 8px;
    margin-bottom: 6px;
    font-size: 12px;
    color: var(--text-muted);
  }
</style>
