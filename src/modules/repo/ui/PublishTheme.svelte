<script lang="ts">
  import { FolderOpen } from '@lucide/svelte';
  import { LIMITS } from '../../../shared/repo';
  import { untrack } from 'svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { getLang } from '../../../shared/i18n';
  import { LANGS } from '../../../shared/i18n/core';
  import { currentSystem } from '../../../shared/adventures';
  import { store } from '../../../renderer/lib/store.svelte';
  import { enabledSystems } from '../../../systems';
  import { packOf } from '../../../systems/packs';
  import { baseTheme, type InstalledTheme } from '../../../shared/sheetTheme';
  import { sheetLibrary, sheetStyleFor } from '../../../systems/pack/sheetPreference.svelte';
  import ThemeControls from '../../../systems/pack/ThemeControls.svelte';
  import { publishTheme, repo, sourceName, sourcesOn, type Found } from './repo.svelte';
  import ThemePreview from './ThemePreview.svelte';

  let { entry, close, system, source: filterSource, lang: filterLang }: { entry?: Found; system: string; source: string; lang: string; close: () => void } = $props();
  const original = untrack(() => entry);
  const current = original?.theme?.systems[0] || untrack(() => system) || currentSystem(store.state.adventures);
  const choices = enabledSystems().filter(s => s.supportsSheetTheme || packOf(s.id));
  const initial = sheetStyleFor(current, packOf(current)?.sheetTheme, null, false).theme;
  const initialTargets = original?.theme?.systems ?? choices.filter(s => s.id === current).map(s => s.id);
  let source = $state(original?.source || untrack(() => filterSource) || sourcesOn()[0]?.id || '');
  let title = $state(original?.title ?? '');
  let description = $state(original?.description ?? '');
  let lang = $state(original?.lang || untrack(() => filterLang) || getLang());
  let targets = $state(initialTargets.slice());
  let universal = $state(!!original && !initialTargets.length);
  let style = $state({ ...(original?.theme?.style ?? initial ?? baseTheme) });
  const supported = $derived(repo.catalogs[source]?.catalog?.features?.includes('themes'));
  let selection = $state(original ? 'original' : 'current');
  let fileTheme = $state<InstalledTheme | null>(null);
  let picking = $state(false);
  let failed = $state(false);
  let customize = $state(false);

  function choose(key: string) {
    const item = key === 'file' ? fileTheme : sheetLibrary.themes.find(t => key === 'installed:' + t.id);
    const restore = key === 'original';
    const systems = item ? item.systems ?? [] : initialTargets;
    selection = key;
    failed = false;
    title = item?.title ?? original?.title ?? '';
    targets = systems.slice();
    universal = !targets.length && !!(item || original);
    style = { ...(item?.theme ?? (restore ? original?.theme?.style : key === 'new' ? baseTheme : initial) ?? baseTheme) };
    customize = key === 'new';
  }

  async function fromFile() {
    picking = true;
    failed = false;
    try {
      const file = await window.api.pickThemeFile();
      if (file) {
        fileTheme = file;
        choose('file');
      }
    } catch {
      failed = true;
    } finally {
      picking = false;
    }
  }

  async function send() {
    if (picking || repo.busy) return;
    if (!supported || !title.trim() || (!universal && !targets.length)) return;
    if (await publishTheme({ source, id: original?.id, title: title.trim(), description, lang,
      theme: { systems: universal ? [] : targets, style } })) close();
  }
</script>

<form onsubmit={e => { e.preventDefault(); void send(); }}>
  <div class="picker">
    <label>{t('repo.themeBase')}
      <select value={selection} onchange={e => choose(e.currentTarget.value)} disabled={picking}>
        {#if original}<option value="original">{t('repo.themeOriginal')}</option>{/if}
        {#if fileTheme}<option value="file">{fileTheme.title} (.sgcontent)</option>{/if}
        {#if sheetLibrary.themes.length}
          <optgroup label={t('repo.themeInstalledList')}>
            {#each sheetLibrary.themes as item (item.id)}
              <option value={'installed:' + item.id}>{item.title}</option>
            {/each}
          </optgroup>
        {/if}
        <option value="current">{t('pack.sheetStyle')}</option>
        <option value="new">{t('repo.themeNew')}</option>
      </select>
    </label>
    <button class="btn" type="button" disabled={picking} onclick={fromFile}><FolderOpen size={16} />{t('repo.themeFile')}</button>
  </div>
  {#if failed}<div role="alert">{t('repo.err.theme')}</div>{/if}
  <div class="editor">
    <div class="fields">
      <label>{t('repo.themeName')}<input bind:value={title} required maxlength={LIMITS.title} /></label>
      <label>{t('repo.themeDescription')}<textarea bind:value={description} rows="3" maxlength={LIMITS.description}></textarea></label>
      <div class="options">
        <label>{t('repo.themeSource')}
          <select bind:value={source} disabled={!!original}>
            {#each sourcesOn() as s (s.id)}<option value={s.id}>{sourceName(s)}</option>{/each}
          </select>
        </label>
        <label>{t('repo.themeLanguage')}
          <select bind:value={lang}>{#each Object.entries(LANGS) as [id, label] (id)}<option value={id}>{label}</option>{/each}</select>
        </label>
      </div>
      <fieldset>
        <legend>{t('repo.themeTargets')}</legend>
        <label><input type="checkbox" bind:checked={universal} />{t('repo.universal')}</label>
        {#each choices as s (s.id)}
          <label><input type="checkbox" disabled={universal} value={s.id} bind:group={targets} />{s.title}</label>
        {/each}
        {#each targets.filter(id => !choices.some(s => s.id === id)) as id (id)}
          <label><input type="checkbox" disabled={universal} value={id} bind:group={targets} />{id}</label>
        {/each}
      </fieldset>
    </div>
    <div>
      <ThemePreview theme={style} />
      <details bind:open={customize}>
        <summary>{t('repo.themeCustomize')}</summary>
        <ThemeControls theme={style} change={next => style = next} pack={!universal && targets.length === 1 ? packOf(targets[0]!) : undefined} />
      </details>
    </div>
  </div>
  <footer>
    {#if !supported}<span class="faint">{t('repo.err.no-themes')}</span>{/if}
    <button class="btn" type="button" onclick={close}>{t('repo.themeCancel')}</button>
    <button class="btn primary" disabled={picking || !supported || !!repo.busy || !title.trim() || (!universal && !targets.length)}>{t(original ? 'repo.themeUpdate' : 'repo.publishTheme')}</button>
  </footer>
</form>

<style>
  form { display:flex; flex-direction:column; min-height:0; flex:1 }
  .picker, footer { display:flex; gap:12px; align-items:end; padding:12px 18px; border-bottom:1px solid var(--border) }
  .picker label { flex:1; font-weight:600 }
  .picker select { font-weight:400 }
  .picker button { height:32px }
  footer { justify-content:flex-end; align-items:center; border-bottom:0; border-top:1px solid var(--border) }
  footer span { margin-right:auto }
  .editor, .options { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr)); gap:26px }
  .editor { padding:18px; overflow:auto; flex:1; align-content:start }
  .options { grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr)); gap:12px }
  .fields, label, fieldset { display:flex; flex-direction:column; gap:8px; min-width:0 }
  .fields { gap:14px }
  fieldset { border:1px solid var(--border); border-radius:6px; padding:12px }
  fieldset label { flex-direction:row; align-items:center }
  input,select,textarea { min-width:0 }
  .fields > label > input { padding:6px 10px; border:1px solid var(--border); border-radius:var(--radius-s); background:var(--bg-primary); color:var(--text-normal) }
  summary { cursor:pointer; color:var(--accent-hover) }
  [role=alert] { padding:8px 18px; color:var(--warning) }
</style>
