<!-- Раздел настроек «Ролевые системы» (модуля приключений): какие системы нужны. Отключённые не предлагаются при выборе системы,
     их карточки и встроенные записи скрыты. Общие для всех хранилищ (settings.json приложения). -->
<script lang="ts">
  import Lead from '../../../renderer/lib/Lead.svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import type { ModuleProps } from '../../../renderer/lib/contrib';
  import { dispatch } from '../../../renderer/lib/store.svelte';
  import { FAMILIES, systemOf, systems } from '../../../systems';
  import { systemFor } from '../../../shared/adventures';
  import { Blocks, Download, FileDown, Globe, Package, Trash2 } from '@lucide/svelte';
  import { autoContent, contentIdOf, installContent, loadCatalogs, officialContent, openRepo, removeContent, repo } from '../../repo/ui/repo.svelte';
  import { onMount } from 'svelte';
  import { closeSettings } from '../../../renderer/lib/nav';
  import { openBuilder } from '../../tools/syspack/store.svelte';
  import { packOf } from '../../../systems/packs';

  let { ms, app }: ModuleProps<'adventures'> = $props();

  const off = $derived(new Set(app.vault.systemsOff));
  // The list of systems changes with the packs (installed, deleted): read again with them.
  const all = $derived((app.vault.systems, [...systems]));
  const onCount = $derived(all.length - off.size);
  const own = (id: string) => app.vault.systems.some((p) => p.id === id && p.own);
  async function remove(id: string, title: string) {
    if (confirm(t('sb.deleteAsk', { name: title }))) await window.api.deleteSystem(id);
  }

  // Что даёт система — строка под названием; whose rules a pack is (its license and attribution), under it.
  const about = (id: string) => systemOf(id).about ?? '';
  const credit = (id: string) => app.vault.systems.find((p) => p.id === id)?.license ?? '';

  // Приключения с этой системой (своей или унаследованной от хранилища) и само хранилище.
  const usedBy = (id: string) =>
    ms.list
      .filter((a) => systemFor(ms, a) === id)
      .map((a) => `${t('common.quote', { text: a })}${off.has(id) ? t('adv.hidden') : ''}`)
      .concat(systemFor(ms, null) === id ? [t('adv.wholeVault')] : []);

  // Content of the systems (their creatures and compendium books, shared/content.ts): what is installed, and the
  // official content of a family not downloaded yet (from the catalog).
  onMount(() => void loadCatalogs());
  const installed = (family: string) => app.vault.content.filter((c) => c.family === family);
  // Installed — what lies in the library (a mark alone may be stale: the folder removed by hand).
  const missing = (family: string) => (repo.info, officialContent(family).filter((e) => !installed(family).some((c) => c.id === contentIdOf(e) || c.title === e.title)));
  async function fromFile() {
    const m = await window.api.installContentFile();
    if (m) repo.info = await window.api.repoInfo();
  }

  async function toggle(id: string, on: boolean) {
    const next = on ? [...off].filter((x) => x !== id) : [...off, id];
    await dispatch('vault', 'setSystemsOff', { list: next });
    // A built-in system turned on gets its data now (Pathfinder 2e), not on the next launch.
    if (on) void autoContent().catch(() => undefined);
  }
</script>

<p class="desc faint">
  <Lead text={t('adv.systemsDesc')} />
</p>
<div class="builder">
  <span class="faint"><Lead text={t('adv.builderDesc')} /></span>
  <span class="buttons">
    <button class="btn" onclick={() => (closeSettings(), openRepo('all', 'systems', 'adventures'))}><Globe size={14} /> {t('adv.findSystems')}</button>
    <button class="btn" onclick={() => (closeSettings(), openBuilder())}><Blocks size={14} /> {t('sb.title')}</button>
    <button class="btn" title={t('adv.contentFromFileHint')} onclick={fromFile}><FileDown size={14} /> {t('adv.contentFromFile')}</button>
  </span>
</div>

{#snippet packages(family: string)}
  {#each installed(family) as c (c.id)}
    <div class="setting content">
      <div class="info">
        <div class="name"><Package size={13} /> {c.title}</div>
        <div class="desc">{['universal', 'sheet-themes'].includes(family) ? t('adv.sheetAddons') : t('adv.contentHas', { cards: c.cards ?? 0, books: c.books ?? 0 })}</div>
      </div>
      <button class="btn" disabled={!!repo.busy} onclick={() => removeContent(c.id, c.title)}><Trash2 size={13} /> {t('repo.removeContent')}</button>
    </div>
  {/each}
  {#each missing(family) as e (e.id)}
    <div class="setting content">
      <div class="info">
        <div class="name"><Package size={13} /> {e.title}</div>
        <div class="desc">{['universal', 'sheet-themes'].includes(family) ? t('adv.sheetAddons') : t('adv.contentMissing')}</div>
      </div>
      <button class="btn primary" disabled={!!repo.busy} onclick={() => installContent(e)}><Download size={13} /> {t('repo.installContent')}</button>
    </div>
  {/each}
{/snippet}

{@render packages('universal')}
{@render packages('sheet-themes')}
{#each FAMILIES as f (f.id)}
  {#each all.filter((s) => s.family === f.id) as s (s.id)}
    {@const on = !off.has(s.id)}
    {@const used = usedBy(s.id)}
    <label class="setting">
      <div class="info">
        <div class="name">
          {s.title}
          {#if packOf(s.id)}<button class="link" onclick={(e) => (e.preventDefault(), closeSettings(), openBuilder(s.id))}>{t('adv.openInBuilder')}</button>{/if}
          {#if own(s.id)}
            <button class="icon-btn del" title={t('adv.deleteSystem')} onclick={(e) => (e.preventDefault(), remove(s.id, s.title))}><Trash2 size={13} /></button>
          {/if}
        </div>
        <div class="desc">
          {about(s.id)}
          {#if credit(s.id)}<div class="credit">{credit(s.id)}</div>{/if}
          {#if used.length}<div class="used">{t('adv.usedBy', { list: used.join(', ') })}</div>{/if}
        </div>
      </div>
      <input
        type="checkbox"
        checked={on}
        disabled={on && onCount <= 1}
        title={on && onCount <= 1 ? t('adv.keepOne') : ''}
        onchange={(e) => toggle(s.id, e.currentTarget.checked)}
      />
    </label>
  {/each}
  {@render packages(f.id)}
{/each}

<style>
  .desc {
    margin: 0 0 12px;
    font-size: 13px;
  }
  .setting .desc {
    margin: 0;
  }
  label.setting {
    cursor: pointer;
  }
  .used {
    color: var(--text-faint);
  }
  .credit {
    color: var(--text-muted);
    font-size: 12px;
    white-space: pre-line;
  }
  .content .name {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .builder {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 0 0 12px;
    font-size: 13px;
  }
  .builder > .faint {
    min-width: 0;
  }
  .buttons {
    display: flex;
    flex-wrap: nowrap;
    flex: none;
    gap: 6px;
  }
  .del {
    margin-left: 4px;
    vertical-align: middle;
  }
  .link {
    margin-left: 6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font-size: 12px;
    cursor: pointer;
  }
</style>
