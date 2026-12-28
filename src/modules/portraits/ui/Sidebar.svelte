<!-- Боковая панель: папки персонажей из хранилища. -->
<script lang="ts">
  import ContextMenu, { menuAt, type MenuItem } from '../../../renderer/lib/ContextMenu.svelte';
  import { folderMenu } from '../../vault/ui/folderMenu.svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { sameRef } from '../../../shared/cards';
  import { Images, Skull, Users, ScrollText } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import { bestiary, connectCards } from '../../bestiary/ui/cards.svelte';
  import { monsterGroups } from './monsters';
  import { cardTiles } from './tiles';
  import type { ModuleProps } from '../../../renderer/lib/contrib';
  import { characterGroups } from '../library';
  import { openTab } from '../../../renderer/lib/nav';
  import { ui, currentSheet, openSheet } from './ui.svelte';
  import { withSheets } from '../sheets';

  let { app }: ModuleProps<'portraits'> = $props();
  const groups = $derived(withSheets(cardTiles(app.vault.tree ? characterGroups(app.vault.tree, app.vault.name, app.adventures) : []), bestiary.all));
  onMount(connectCards);
  const monsters = $derived(monsterGroups(bestiary.all, app.adventures, app.vault.name, bestiary.filters.lang === 'all' ? 'ru' : bestiary.filters.lang));
  const sheet = $derived(currentSheet(app));
  const total = $derived(groups.reduce((n, g) => n + g.count, 0) + monsters.reduce((n, g) => n + g.items.length, 0));
  function selectGroup(key: string) {
    ui.sheet = null;
    ui.group = key;
    openTab('portraits');
  }

  // A folder's menu (a right click): the same as in the Files tree.
  let menu = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const groupMenu = (e: MouseEvent, path: string) => {
    ui.group = path;
    menu = { ...menuAt(e), items: folderMenu(path) };
  };
</script>

<div class="list">
  <button class="item" data-nav class:active={!sheet && ui.group === 'all'} onclick={() => selectGroup('all')}>
    <Images size={14} />
    <span class="name">{t('portraits.all')}</span>
    <span class="count">{total}</span>
  </button>
  {#each groups as g (g.key)}
    <button class="item" data-nav class:active={!sheet && ui.group === g.key} title={g.key} onclick={() => selectGroup(g.key)} oncontextmenu={(e) => groupMenu(e, g.key)}>
      <Users size={14} />
      <span class="name">{g.title}</span>
      <span class="count">{g.count}</span>
    </button>
    {#each g.members as member (member.ref.id)}
      <button class="item member" data-nav class:active={sameRef(sheet, member.ref)}
        title={t('portraits.openSheet') + ' · ' + member.name} onclick={() => openSheet(app, member.ref)}>
        <ScrollText size={13} /><span class="name">{member.name}</span>
      </button>
    {/each}
  {/each}
  {#each monsters as g (g.key)}
    <button class="item" data-nav class:active={!sheet && ui.group === g.key} onclick={() => selectGroup(g.key)}>
      <Skull size={14} />
      <span class="name">{g.title}</span>
      <span class="count">{g.items.length}</span>
    </button>
  {/each}
</div>

{#if menu}<ContextMenu x={menu.x} y={menu.y} items={menu.items} onclose={() => (menu = null)} />{/if}

<style>
  .list {
    padding: 0 6px;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 5px 8px;
    border: 0;
    border-radius: var(--radius-s);
    background: none;
    color: var(--text-muted);
    text-align: left;
    cursor: pointer;
  }
  .member { padding-left: 30px; }
  .item:hover {
    background: var(--bg-hover);
    color: var(--text-normal);
  }
  .item.active {
    background: var(--bg-active);
    color: var(--text-normal);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    color: var(--text-faint);
    font-size: 12px;
  }
</style>
