<script lang="ts">
  import { FolderOpen, X, Play, Plus, Download } from '@lucide/svelte';
  import { dispatch, store } from '../lib/store.svelte';
  import { t } from '../lib/i18n.svelte';
  import { tr } from '../../shared/i18n';
  import ChooseSystems from './ChooseSystems.svelte';
  import icon from '../../../build/icon.png';

  import { workspace } from './workspace.svelte';
  import { openRepo } from '../../modules/repo/ui/repo.svelte';
  import { advUi } from '../../modules/adventures/ui/ui.svelte';
  import { ui as sceneUi } from '../../modules/scenes/ui/ui.svelte';
  import anchor from './anchor.jpg';

  let choice = $state<'ru' | 'en'>();
  const language = $derived(choice ?? (store.state.vault.lang === 'ru' ? 'ru' : 'en'));
  let configured = false;
  let setup = $state(false);
  let busy = $state(false);
  let error = $state(false);
  async function begin(mode: 'demo' | 'create' | 'repo') {
    if (busy) return;
    if (mode === 'create' && store.state.vault.chooseSystems && !configured) {
      setup = true;
      return;
    }
    busy = true;
    error = false;
    try {
      const state = mode === 'demo' ? await dispatch('vault', 'demo', { language }) : await dispatch('vault', 'choose');
      if (!state.vault.root) return;
      const tab = mode === 'demo' ? 'scenes' : 'adventures';
      workspace.sidebar = tab;
      workspace.sidebarOpen = true;
      workspace.openTab(tab);
      if (mode === 'demo') {
        sceneUi.selected = null;
        workspace.panelOpen = true;
      } else if (mode === 'repo') openRepo('all', 'adventures');
      else {
        advUi.supplement = null;
        advUi.create = true;
      }
    } catch {
      error = true;
    } finally {
      busy = false;
    }
  }

  const recent = $derived(store.state.vault.recent);
  const name = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;
</script>

<div class="welcome">
  <div class="title-strip drag"></div>
  <div class="card">
    <img class="logo" src={icon} width="96" height="96" alt="" />
    <h1>Scrying Glass</h1>
    {#if setup}
      <ChooseSystems ondone={() => { setup = false; configured = true; void begin('create'); }} />
      <button class="btn" onclick={() => (setup = false)}>{t('adv.cancel')}</button>
    {:else}
      <button class="demo" style:background-image={'linear-gradient(90deg, #090e17ee, #090e1744), url(' + anchor + ')'} disabled={busy} onclick={() => begin('demo')}>
        <span><Play size={14} /> {t('welcome.demo')}</span>
        <strong>{tr(language, 'welcome.anchor')}</strong>
        <small>{tr(language, 'welcome.intro')}</small>
      </button>
      <div class="demo-lang" role="group" aria-label={t('welcome.demoLanguage')} title={t('welcome.demoCopies')}>
        <span>{t('welcome.demoLanguage')}</span>
        {#each (['ru', 'en'] as const) as lang}
          <button class="btn" disabled={busy} aria-pressed={language === lang} onclick={() => choice = lang}>{lang === 'ru' ? 'Русский' : 'English'}</button>
        {/each}
      </div>
      <p class="muted">{t('welcome.folder')}</p>
      <div class="actions">
        <button class="btn primary big" disabled={busy} onclick={() => begin('create')}><Plus size={16} /> {t('welcome.create')}</button>
        <button class="btn big" disabled={busy} onclick={() => begin('repo')}><Download size={16} /> {t('welcome.repo')}</button>
        <button class="btn big" disabled={busy} onclick={() => dispatch('vault', 'choose')}><FolderOpen size={16} /> {t('welcome.open')}</button>
      </div>
      {#if error}<p role="alert">{t('welcome.fail')}</p>{/if}
      {#if recent.length}
        <div class="pane-title">{t('welcome.recent')}</div>
        <ul>
          {#each recent as r (r)}
            <li>
              <button class="recent" title={r} onclick={() => dispatch('vault', 'open', { root: r })}>
                <span class="name">{name(r)}</span>
                <span class="path faint">{r}</span>
              </button>
              <button class="icon-btn" title={t('welcome.forget')} onclick={() => dispatch('vault', 'forget', { root: r })}>
                <X size={14} />
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
</div>

<style>
  .title-strip {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: var(--title-h);
  }
  .welcome {
    display: grid;
    place-items: center;
    height: 100vh;
    overflow: auto;
    padding: 24px;
  }
  .card {
    width: min(520px, 100%);
    text-align: center;
  }
  .demo {
    display: grid;
    gap: 8px;
    width: 100%;
    padding: 28px 22px;
    text-align: left;
    border-radius: 14px;
    border: 1px solid #aa8555;
    background-size: cover;
    background-position: center;
    color: white;
    cursor: pointer;
    margin: 20px 0;
    text-shadow: 0 1px 5px #000;
  }
  .demo-lang { display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap; font-size: 13px; margin: -8px 0 24px; }
  .demo-lang [aria-pressed=true] { border-color: var(--accent); color: var(--accent); }
  .demo:hover { border-color: #ffce7e; }
  .demo span { display: flex; align-items: center; gap: 6px; color: #ffda92; font-weight: 600; }
  .demo strong { font: 26px Georgia, serif; }
  .demo small { font-size: 13px; }
  .actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
  .logo {
    border-radius: 22%;
  }
  h1 {
    margin: 8px 0 12px;
    font-size: 24px;
    font-weight: 600;
  }
  p {
    margin: 0 0 20px;
    line-height: 1.5;
  }
  .big {
    padding: 8px 18px;
    font-size: 14px;
  }
  .pane-title {
    margin-top: 28px;
    text-align: left;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    text-align: left;
  }
  li {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .recent {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 10px;
    border: 0;
    border-radius: var(--radius-s);
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .recent:hover {
    background: var(--bg-hover);
  }
  .path {
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
