<script lang="ts">
  import { Swords } from '@lucide/svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { addEntryToFight, entryCombatant } from './combat';
  import type { EntryItem } from './store.svelte';

  let { item }: { item: Pick<EntryItem, 'entry' | 'path'> } = $props();
  const c = $derived(entryCombatant(item));
  let adding = $state(false);

  async function add() {
    if (!c || adding) return;
    adding = true;
    try {
      await addEntryToFight(c);
    } finally {
      adding = false;
    }
  }
</script>

{#if c}
  <button class="btn to-fight" disabled={adding} onclick={add}><Swords size={14} /> {t('init.toFight')}</button>
{/if}

<style>
  .to-fight {
    flex: none;
    margin-left: auto;
  }
</style>
