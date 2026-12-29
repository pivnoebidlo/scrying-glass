<!-- Вкладка «Персонажи»: портреты из папок characters и party, сгруппированные по папкам. У портрета может быть
     карточка NPC или лист персонажа (лежит рядом в той же папке): статблок и кнопка «в инициативу». Ниже — монстры
     приключения (карточки из его папок бестиария), чтобы накидывать их в бой отсюда же. -->
<script lang="ts">
  import { t } from '../../../renderer/lib/i18n.svelte';
  import RoleFolderNames from '../../../renderer/lib/RoleFolderNames.svelte';
  import CardView from '../../bestiary/ui/CardView.svelte';
  import { refKey } from '../../../shared/cards';
  import { Search, ArrowLeft, ScrollText } from '@lucide/svelte';
  import type { ModuleProps } from '../../../renderer/lib/contrib';
  import { caption, characterGroups } from '../library';
  import ImageCard from '../../../renderer/lib/ImageCard.svelte';
  import PasteButton from '../../../renderer/lib/PasteButton.svelte';
  import Caption from './Caption.svelte';
  import CardBar from './CardBar.svelte';
  import ThumbSize from '../../../renderer/lib/ThumbSize.svelte';
  import { thumbs } from '../../../renderer/lib/thumbs.svelte';
  import { onMount } from 'svelte';
  import { bestiary, connectCards } from '../../bestiary/ui/cards.svelte';
  import { folderRole } from '../../../shared/vault';
  import { ChevronDown, ClipboardPaste, CloudDownload, Download, FileJson } from '@lucide/svelte';
  import ContextMenu, { menuAt, type MenuItem } from '../../../renderer/lib/ContextMenu.svelte';
  import { importersOf } from '../../../systems';
  import { systemUi } from '../../../systems/ui';
  import { currentSystem } from '../../../shared/adventures';
  import { connectCardNames } from './cardNames.svelte';
  import { ui, currentSheet, openSheet } from './ui.svelte';
  import { withSheets } from '../sheets';
  import MonsterTile from './MonsterTile.svelte';
  import { monsterGroups } from './monsters';
  import { cardTiles } from './tiles';
  import { sortable } from '../../../renderer/lib/sortable';
  import { applyOrder } from '../../../shared/order';

  let { ms, app }: ModuleProps<'portraits'> = $props();

  onMount(connectCards);
  const sheet = $derived(currentSheet(app));
  function showTop(node: HTMLElement) {
    node.scrollIntoView({ block: 'start' });
  }

  // Импорт персонажа сразу в папку партии текущего приключения (её создаёт проверка папок при запуске);
  // без текущего приключения — спросить, куда.
  let status = $state('');
  const partyPlace = () => {
    const a = app.adventures.current;
    const party = a && app.vault.tree?.folders.find((f) => f.path === a)?.folders.find((f) => folderRole(f.name) === 'party');
    return party ? ({ scope: 'vault', folder: party.path } as const) : null;
  };
  function show(text: string | null) {
    if (!text) return;
    status = text.replace(/\n/g, ' · ');
    setTimeout(() => (status = ''), 5000);
  }
  const importCharacter = async () => show(await bestiary.importFiles(partyPlace()));
  const pasteCharacter = async () => show(await bestiary.importClipboard(partyPlace()));
  onMount(connectCardNames);

  // Where a character comes from: a file, the clipboard, or the GM's account of an importer of the adventure's system (D&D: LSS).
  const importers = $derived(importersOf(currentSystem(app.adventures)));
  const PartyRest = $derived(systemUi(currentSystem(app.adventures))?.partyRest);
  const Room = $derived(systemUi(currentSystem(app.adventures))?.roomPanel);
  const accounts = $derived(importers.filter((i) => i.account?.characters && !(Room && app.adventures.current && i.id === 'lss')));
  let importMenu = $state<{ x: number; y: number } | null>(null);
  const importItems = $derived<MenuItem[]>([
    { label: t('best.importFile'), icon: FileJson, action: importCharacter },
    ...(importers.length ? [{ label: t('best.pasteCharacter'), icon: ClipboardPaste, action: pasteCharacter }] : []),
    ...accounts.map((imp) => ({
      label: t('best.fromAccount', { source: imp.title }),
      icon: CloudDownload,
      action: () => (bestiary.accountImport = { importer: imp.id }),
    })),
  ]);

  const groups = $derived(
    withSheets(cardTiles(app.vault.tree ? characterGroups(app.vault.tree, app.vault.name, app.adventures) : []), bestiary.all).map((g) => ({
      ...g,
      items: applyOrder(g.items, (f) => f.path, app.order.groups[g.key]),
    }))
  );
  const visible = $derived.by(() => {
    const q = ui.search.trim().toLowerCase();
    return groups
      .filter((g) => ui.group === 'all' || g.key === ui.group)
      .map(g => ({
        ...g,
        items: q ? g.items.filter(f => caption(ms, f.path).toLowerCase().includes(q)) : g.items,
        standalone: q ? g.standalone.filter(c => c.name.toLowerCase().includes(q)) : g.standalone,
      }))
      .filter(g => g.items.length || g.standalone.length || !q);
  });
  const collapsed = $state<Record<string, boolean>>({});

  const monsters = $derived(
    monsterGroups(bestiary.all, app.adventures, app.vault.name, bestiary.filters.lang === 'all' ? 'ru' : bestiary.filters.lang).map((g) => ({
      ...g,
      items: applyOrder(g.items, (c) => c.ref.id, app.order.groups[g.key]),
    }))
  );
  const visibleMonsters = $derived.by(() => {
    const q = ui.search.trim().toLowerCase();
    return monsters
      .filter((g) => ui.group === 'all' || g.key === ui.group)
      .map((g) => ({ ...g, items: q ? g.items.filter((c) => c.name.toLowerCase().includes(q)) : g.items }))
      .filter((g) => g.items.length);
  });
</script>

{#if sheet}
  {#key refKey(sheet)}
    <div class="back" use:showTop>
      <button class="btn" onclick={() => ui.sheet = null}><ArrowLeft size={15} />{t('portraits.back')}</button>
    </div>
    <CardView {app} ref={sheet} workspace onselect={ref => openSheet(app, ref)}
      onremoved={() => { if (currentSheet(app) === sheet) ui.sheet = null; }} />
  {/key}
{:else}
<div class="view">
  <header class="toolbar">
    <label class="search">
      <Search size={14} />
      <input type="text" placeholder={t('common.searchByName')} bind:value={ui.search} />
    </label>
    {#if PartyRest}{#key app.adventures.current}<PartyRest />{/key}{/if}
    <PasteButton {app} role="characters" />
    <button
      class="btn"
      title={t('portraits.importHint')}
      onclick={(e) => (importMenu = menuAt(e))}
      oncontextmenu={(e) => (importMenu = menuAt(e))}
      ><Download size={14} /> {t('portraits.import')}<ChevronDown size={13} /></button
    >
    {#if importMenu}
      <ContextMenu x={importMenu.x} y={importMenu.y} items={importItems} onclose={() => (importMenu = null)} />
    {/if}
    {#if status}<span class="status">{status}</span>{/if}
    <div class="spacer"></div>
    <ThumbSize grid="portraits" />
  </header>

  {#if Room && app.adventures.current}
    {#key app.adventures.current}<Room onopen={ref => openSheet(app, ref)} />{/key}
  {/if}

  {#if groups.length === 0 && monsters.length === 0}
    <div class="empty">
      <p>{t('portraits.none')}</p>
      <p class="faint">
        {t('common.createFolder')} <RoleFolderNames role="characters" /> {t('common.inAdventure')} {t('portraits.anyOther')}
      </p>
    </div>
  {:else if visible.length === 0 && visibleMonsters.length === 0}
    <div class="empty faint">{t('common.nothingFound')}</div>
  {/if}

  {#each visible as g (g.key)}
    <section>
      <button class="group-title" title={g.key} onclick={() => (collapsed[g.key] = !collapsed[g.key])}>
        {collapsed[g.key] ? '▸' : '▾'} {g.title} <span class="faint">{g.items.length + g.standalone.length}</span>
      </button>
      {#if !collapsed[g.key]}
        <div class="grid" style:--thumb="{thumbs.portraits}px">
          {#each g.standalone as c (c.ref.id)}
            <button class="standalone" onclick={() => openSheet(app, c.ref)}>
              <ScrollText size={26} /><strong>{c.name}</strong>
              {#if c.subtitle}<small>{c.subtitle}</small>{/if}
              <span>{t('portraits.openSheet')}</span>
            </button>
          {/each}
          {#each g.items as f (f.path)}
            <div use:sortable={{ group: g.key, id: f.path, ids: g.items.map((x) => x.path), disabled: !!ui.search.trim(), file: f.path }}>
              <ImageCard path={f.path} primary="portrait">
                <Caption path={f.path} />
                <CardBar path={f.path} name={caption(ms, f.path)} />
              </ImageCard>
            </div>
          {/each}
        </div>
      {/if}
    </section>
  {/each}

  {#each visibleMonsters as g (g.key)}
    <section>
      <button class="group-title" onclick={() => (collapsed[g.key] = !collapsed[g.key])}>
        {collapsed[g.key] ? '▸' : '▾'} {g.title} <span class="faint">{g.items.length}</span>
      </button>
      {#if !collapsed[g.key]}
        <div class="grid" style:--thumb="{thumbs.portraits}px">
          {#each g.items as c (c.ref.id)}
            <div use:sortable={{ group: g.key, id: c.ref.id, ids: g.items.map((x) => x.ref.id), disabled: !!ui.search.trim() }}>
              <MonsterTile card={c} />
            </div>
          {/each}
        </div>
      {/if}
    </section>
  {/each}
</div>
{/if}

<style>
  .back { position: sticky; top: 0; z-index: 2; background: var(--bg-primary); padding: 10px 24px; border-bottom: 1px solid var(--border); }
  .standalone { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 8px; min-height: 150px; padding: 14px; cursor: pointer; overflow-wrap: anywhere; color: var(--text-normal); background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-m); }
  .standalone:hover { border-color: var(--accent); }
  .standalone small { color: var(--text-muted); }
  .standalone span { padding: 5px 8px; background: var(--accent-soft); border-radius: var(--radius-s); }
  .view {
    padding: 0 20px 20px;
  }
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    padding: 12px 0;
    background: var(--bg-primary);
  }
  .spacer {
    flex: 1;
  }
  .status {
    padding: 4px 8px;
    border-radius: var(--radius-s);
    background: var(--accent-soft);
    font-size: 12px;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    border: 1px solid var(--border);
    border-radius: var(--radius-s);
    color: var(--text-faint);
  }
  .search:focus-within {
    border-color: var(--accent);
  }
  .search {
    flex: 0 1 220px;
    min-width: 120px;
  }
  .search input {
    width: 100%;
    min-width: 0;
    border: 0;
    padding: 5px 0;
    background: none;
  }
  .group-title {
    margin: 14px 0 10px;
    padding: 0;
    border: 0;
    background: none;
    font-weight: 600;
    cursor: pointer;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--thumb), 1fr));
    gap: 12px;
  }
  .empty {
    max-width: 460px;
    margin: 40px auto;
    text-align: center;
  }
</style>
