<script lang="ts">
  import { getLang } from '../../shared/i18n';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { loc, type SystemPack } from '../../shared/syspack';
  import { palette, type SheetTheme } from '../../shared/sheetTheme';

  let { pack, theme, change }: {
    pack?: SystemPack;
    theme: SheetTheme;
    change: (next: SheetTheme) => void;
  } = $props();
  const tracks = $derived(pack?.sections.flatMap(s => s.fields).filter(f => f.type === 'track' && !f.hidden) ?? []);
</script>

<div class="palette">
  {#each palette as key (key)}
    <label>
      <input type="color" value={theme[key]} oninput={e => change({ ...theme, [key]: e.currentTarget.value })} />
      {t(`pack.${key}`)}
    </label>
  {/each}
  <label>
    {t('pack.headings')}
    <select value={theme.font} onchange={e => change({ ...theme, font: e.currentTarget.value === 'sans' ? 'sans' : 'serif' })}>
      <option value="serif">{t('pack.serif')}</option>
      <option value="sans">{t('pack.sans')}</option>
    </select>
  </label>
  {#if tracks.length}
    <label>
      {t('pack.highlight')}
      <select value={theme.highlight ?? ''} onchange={e => change({ ...theme, highlight: e.currentTarget.value || undefined })}>
        <option value="">—</option>
        {#each tracks as f (f.key)}<option value={f.key}>{loc(f.title, getLang())}</option>{/each}
      </select>
    </label>
  {/if}
</div>

<style>
  .palette, label { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
  .palette { margin: 8px 0; gap: 10px 16px; font-size: 12px; }
  input[type="color"] { padding: 1px; width: 32px; height: 28px; cursor: pointer; }
  select { max-width: 100%; }
</style>
