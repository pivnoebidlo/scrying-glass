<script lang="ts">
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { blankPack } from '../../../shared/syspack';
  import { palette, type SheetTheme } from '../../../shared/sheetTheme';
  import SheetFrame from '../../../systems/SheetFrame.svelte';
  let { theme, small = false }: { theme: SheetTheme; small?: boolean } = $props();
  const pack = $derived({ ...blankPack('preview', ''), sheetTheme: theme });
</script>

{#if small}
  <span class="sample" style:background={theme.paper} style:color={theme.trim}>
    {#if theme.outline || theme.fill}
      <svg aria-hidden="true" viewBox="0 0 100 48" width="62" height="36">
        {#if theme.outline}<path d={theme.outline} fill="none" stroke="currentColor" stroke-width="1.7" />{/if}
        {#if theme.fill}<path d={theme.fill} fill={theme.accent} />{/if}
      </svg>
    {:else}
      <b style:font-family={theme.font === 'serif' ? 'Georgia, serif' : 'system-ui'}>Aa</b>
    {/if}
  </span>
{:else}
  <div class="preview">
    <div class="caption">{t('repo.themePreview')}
      <span class="colors">{#each palette as k (k)}<i style:background={theme[k]} title={theme[k]}></i>{/each}</span>
    </div>
    <SheetFrame name={t('repo.themeDemo')} system="preview" {pack} draft>
      <section>
        <h3>{t('repo.themeStat')}</h3>
        <div class="traits">
          {#each [t('repo.themeA'), t('repo.themeB'), t('repo.themeC')] as label, i (label)}
            <div class="trait">{label}
              <span class="points">{#each [1,2,3,4,5] as n (n)}<i class:on={n <= [3,4,2][i]!}></i>{/each}</span>
            </div>
          {/each}
        </div>
      </section>
    </SheetFrame>
  </div>
{/if}

<style>
  .sample { display:grid;place-items:center;flex:none;width:70px;height:56px;border-radius:5px;border:1px solid var(--border);font-size:24px }
  .preview { margin:16px 0;max-width:680px }
  .caption, .colors, .points { display:flex;align-items:center;gap:6px }
  .caption { justify-content:space-between;margin-bottom:8px;color:var(--text-muted) }
  i { width:11px;height:11px;border:1px solid var(--border);border-radius:50% }
  .colors i { width:18px;height:18px }
  .traits { display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,108px),1fr));gap:5px }
  .trait { background:var(--bg-secondary);padding:10px;border:1px solid var(--border);border-radius:3px;overflow-wrap:anywhere }
  .points { margin-top:8px;gap:4px }
  .points i { border-color:var(--trim) }
  .points i.on { background:var(--accent);border-color:var(--accent) }
</style>
