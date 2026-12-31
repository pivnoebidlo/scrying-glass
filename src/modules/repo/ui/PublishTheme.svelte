<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { getLang } from '../../../shared/i18n';
  import { LANGS } from '../../../shared/i18n/core';
  import { currentSystem } from '../../../shared/adventures';
  import { store } from '../../../renderer/lib/store.svelte';
  import { enabledSystems } from '../../../systems';
  import { packOf } from '../../../systems/packs';
  import { baseTheme } from '../../../shared/sheetTheme';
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
  async function send() {
    if (!supported || !title.trim() || (!universal && !targets.length)) return;
    if (await publishTheme({ source, id: original?.id, title: title.trim(), description, lang,
      theme: { systems: universal ? [] : targets, style } })) close();
  }
</script>

<div class="editor">
  <form onsubmit={e => { e.preventDefault(); void send(); }}>
    <label>{t('repo.themeName')}<input bind:value={title} required maxlength="100" /></label>
    <label>{t('repo.themeDescription')}<textarea bind:value={description} rows="3"></textarea></label>
    <label>{t('repo.themeSource')}
      <select bind:value={source} disabled={!!original}>
        {#each sourcesOn() as s (s.id)}<option value={s.id}>{sourceName(s)}</option>{/each}
      </select>
    </label>
    <label>{t('repo.themeLanguage')}
      <select bind:value={lang}>{#each Object.entries(LANGS) as [id, label] (id)}<option value={id}>{label}</option>{/each}</select>
    </label>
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
    {#if !supported}<p class="faint">{t('repo.err.no-themes')}</p>{/if}
    <div>
      <button class="btn primary" disabled={!supported || !!repo.busy || !title.trim() || (!universal && !targets.length)}>{t(original ? 'repo.themeUpdate' : 'repo.publishTheme')}</button>
      <button class="btn" type="button" onclick={close}>{t('repo.themeCancel')}</button>
    </div>
  </form>
  <div>
    <ThemePreview theme={style} />
    <label>{t('repo.themeBase')}
      <select onchange={e => { style = { ...(sheetLibrary.themes.find(x => x.id === e.currentTarget.value)?.theme ?? (e.currentTarget.value === 'new' ? baseTheme : original?.theme?.style ?? initial ?? baseTheme)) }; }}>
        <option value="">{t('pack.sheetStyle')}</option>
        <option value="new">{t('repo.themeNew')}</option>
        {#each sheetLibrary.themes as item (item.id)}<option value={item.id}>{item.title}</option>{/each}
      </select>
    </label>
    <ThemeControls theme={style} change={next => style = next} pack={!universal && targets.length === 1 ? packOf(targets[0]!) : undefined} />
  </div>
</div>

<style>
  .editor { display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:26px;padding:20px;overflow:auto }
  form, label, fieldset { display:flex;flex-direction:column;gap:8px;min-width:0 }
  form { gap:14px }
  fieldset { border:1px solid var(--border);border-radius:6px;padding:12px }
  fieldset label { flex-direction:row;align-items:center }
  input,select,textarea { min-width:0 }
  form > label > input { padding:6px 10px; border:1px solid var(--border); border-radius:var(--radius-s); background:var(--bg-primary); color:var(--text-normal) }
</style>
