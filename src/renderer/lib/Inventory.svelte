<script lang="ts">
  import { BookOpen, X } from '@lucide/svelte';
  import type { Card } from '../../shared/cards';
  import { MAX_DESCRIPTION, MAX_ITEM_NAME, MAX_QUANTITY, type InventoryAction } from '../../shared/inventory';
  import { peekEntryAt } from './entry/peek.svelte';
  import { inventoryPlugin, sheetInventory } from '../../systems';
  import { t } from './i18n.svelte';
  import { sheetHost, sheetRef } from './sheetusage.svelte';

  let { card }: { card: Card } = $props();
  const hostOf = sheetHost();
  const refOf = sheetRef();
  const host = $derived(hostOf());
  const ref = $derived(refOf?.());
  const editable = $derived(!host?.view && (host?.player ? !!host.inventory : !!ref && ref.scope !== 'srd'));
  const items = $derived(sheetInventory(card, host?.used(card)));
  const equip = $derived(inventoryPlugin(card.system)?.equip);
  let note = $state<{ id: string; before: string; description: string }>();
  async function saveNote() {
    if (!note || saving) return;
    saving = true;
    if (await send({ type: 'inventoryDescribe', ...note })) note = undefined;
    saving = false;
  }
  let adding = $state(false);
  let saving = $state(false);
  let name = $state('');
  let quantity = $state<number | undefined>(1);
  let selected = $state('');
  let suggestions = $state<string[]>([]);
  let failed = $state(false);
  let undo = $state<string | null>(null);

  $effect(() => {
    if (note && !items.some(item => item.id === note?.id)) note = undefined;
  });
  $effect(() => {
    const query = name.trim();
    const phone = host?.inventorySuggestions;
    const system = card.system;
    suggestions = [];
    if (!adding || query.length < 2 || query === selected) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const found = await (phone ? phone(query) : window.api.inventorySuggestions(system, query));
        if (active) suggestions = found;
      } catch {
        // The form still accepts a name when the compendium is unavailable.
      }
    }, 180);
    return () => { active = false; clearTimeout(timer); };
  });

  async function send(action: InventoryAction): Promise<boolean> {
    try {
      const ok = host?.player
        ? await host.inventory?.(action)
        : ref && await window.api.updateInventory({ scope: ref.scope, id: ref.id }, action);
      failed = !ok;
      return !!ok;
    } catch {
      failed = true;
      return false;
    }
  }

  async function step(id: string, by: -1 | 1) {
    if (await send({ type: 'inventoryStep', id, by })) undo = by === -1 ? id : null;
  }

  async function remove(id: string, name: string, n: number) {
    if (n && !confirm(t('pack.removeItemQ', { name, n }))) return;
    if (await send({ type: 'inventoryRemove', id }) && undo === id) undo = null;
  }

  async function undoSpend() {
    const id = undo;
    if (!id) return;
    undo = null;
    if (!(await send({ type: 'inventoryStep', id, by: 1 })) && !undo) undo = id;
  }

  async function add(e: SubmitEvent) {
    e.preventDefault();
    if (!name.trim() || !quantity || saving) return;
    saving = true;
    if (await send({ type: 'inventoryAdd', name, quantity })) {
      name = '';
      selected = '';
      quantity = 1;
      adding = false;
    }
    saving = false;
  }
</script>

{#if items.length || editable}
  <section class="inventory">
    <h3>{t(equip ? 'pack.bag' : 'pack.inventory')}</h3>
    {#if items.length}
      <ul>
        {#each items as item (item.id)}
          <li data-jump={'item-' + item.id}>
            <div class="item">
              {#if host?.itemEntries?.includes(item.id)}
                <button class="description" onclick={() => peekEntryAt(item.id, item.name)}>{item.name} <BookOpen size={16}/></button>
              {:else}
                <span>{item.name}</span>
              {/if}
              {#if editable}
                <button class="note" disabled={!!note} aria-label={t('pack.itemNote') + ' · ' + item.name}
                  onclick={() => note = { id: item.id, before: item.description ?? '', description: item.description ?? '' }}>
                  {item.description || '+ ' + t('pack.itemNote')}
                </button>
              {:else if item.description}
                <small class="note">{item.description}</small>
              {/if}
              {#if equip && item.quantity && (editable || item.equipped)}
                {#if editable}
                  <button class="equip" aria-pressed={!!item.equipped} aria-label={t('pack.equip') + ' · ' + item.name}
                    onclick={() => send({ type: 'inventoryEquip', id: item.id, equipped: !item.equipped })}>
                    {item.equipped ? '✓ ' + t('pack.equipped') : t('pack.stowed')}
                  </button>
                {:else}
                  <small>{t('pack.equipped')}</small>
                {/if}
              {/if}
            </div>
            <span class="quantity" aria-label={t('pack.counterRemaining')}>{item.quantity}</span>
            {#if editable}
              <button type="button" class="btn" aria-label={t('pack.counterSpend', { name: item.name })} disabled={item.quantity === 0} onclick={() => step(item.id, -1)}>−</button>
              <button type="button" class="btn" aria-label={t('pack.inventoryIncrease', { name: item.name })} disabled={item.quantity === MAX_QUANTITY} onclick={() => step(item.id, 1)}>+</button>
              <button type="button" class="btn remove" aria-label={t('pack.inventoryRemove', { name: item.name })} title={t('pack.inventoryRemove', { name: item.name })} onclick={() => remove(item.id, item.name, item.quantity)}><X size={14} /></button>
            {/if}
            {#if editable && note?.id === item.id}
              <form class="note-form" onsubmit={event => { event.preventDefault(); void saveNote(); }}>
                <textarea rows="3" maxlength={MAX_DESCRIPTION} aria-label={t('pack.itemNote')} bind:value={note.description}></textarea>
                <button class="btn" disabled={saving}>{t('pack.saveNote')}</button>
                <button type="button" class="btn" disabled={saving} onclick={() => note = undefined}>{t('pack.cancelNote')}</button>
              </form>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if editable}
      <div class="actions">
        <button type="button" class="btn" aria-expanded={adding} onclick={() => (adding = !adding)}>{t('pack.inventoryAdd')}</button>
        {#if undo && items.some((item) => item.id === undo)}
          <button type="button" class="btn" onclick={undoSpend}>{t('pack.inventoryUndo')}</button>
        {/if}
      </div>
      {#if adding}
        <form onsubmit={add}>
          <label>
            <span>{t('pack.inventoryItem')}</span>
            <input type="text" bind:value={name} maxlength={MAX_ITEM_NAME} required />
          </label>
          <label>
            <span>{t('pack.inventoryQuantity')}</span>
            <input type="number" min="1" max={MAX_QUANTITY} step="1" bind:value={quantity} required />
          </label>
          <button type="submit" class="btn" disabled={saving}>{t('pack.inventorySubmit')}</button>
          {#if suggestions.length}
            <div class="suggestions">
              {#each suggestions as suggestion (suggestion)}
                <button type="button" class="btn" onclick={() => { selected = suggestion; name = suggestion; }}>{suggestion}</button>
              {/each}
            </div>
          {/if}
        </form>
      {/if}
      {#if failed}<p role="status">{t('pack.inventoryFailed')}</p>{/if}
    {/if}
  </section>
{/if}

<style>
  .inventory { margin-block: 12px; }
  h3 { margin: 0 0 6px; font-size: 13px; }
  ul { margin: 0 0 8px; padding: 0; list-style: none; }
  .note { display: block; font-size: 12px; color: var(--text-muted); white-space: pre-wrap; overflow-wrap: anywhere; }
  button.note { background: transparent; padding: 4px 0; border: 0; text-align: left; cursor: pointer; }
  button.note:hover { color: var(--accent); }
  .note-form, textarea { width: 100%; }
  li .note-form .btn { width: auto; padding: 0 8px; }
  li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px 0; border-top: 1px solid var(--border); }
  .item { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .description, .equip { appearance: none; background: transparent; border: 0; cursor: pointer; }
  .description { text-align: left; color: var(--text-normal); overflow-wrap: anywhere; width: 100%; padding: 4px 0; }
  .description :global(svg) { vertical-align: middle; color: var(--accent-hover); }
  .description:hover { text-decoration: underline; }
  .description:active { background: var(--accent-soft); }
  .equip, small { display: block; color: var(--text-muted); font-size: 12px; }
  .equip { max-width: 100%; overflow-wrap: anywhere; white-space: normal; margin-top: 3px; padding: 4px 8px; border: 1px solid var(--border); border-radius: 6px; }
  .equip[aria-pressed=true] { color: var(--text-normal); background: var(--accent-soft); border-color: var(--accent); }
  .quantity { min-width: 4ch; font-variant-numeric: tabular-nums; text-align: center; }
  li .btn { display: inline-grid; place-items: center; flex: none; width: 26px; height: 26px; padding: 0; }
  .remove:hover, .remove:focus-visible { color: var(--danger); }
  .actions, .suggestions { display: flex; flex-wrap: wrap; gap: 4px; }
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; margin-top: 8px; }
  form label { display: grid; gap: 3px; flex: none; width: 8ch; }
  form label:first-child { flex: 1 1 12ch; width: auto; }
  form label span { font-size: 11px; color: var(--text-muted); }
  input { width: 100%; min-width: 0; }
  .suggestions { width: 100%; }
  .suggestions .btn { white-space: normal; text-align: left; }
  [role="status"] { color: var(--danger); margin: 4px 0 0; }
  @media (pointer: coarse) {
    li .btn { width: 36px; height: 36px; }
  }
</style>
