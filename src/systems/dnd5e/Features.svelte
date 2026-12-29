<script lang="ts">
  import Recovery from './Recovery.svelte';
  import type { Card } from '../../shared/cards';
  import type { HealthResult, ResourceCommand, RoomDetails } from '../../shared/lssRoom';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { markdown } from '../../renderer/lib/markdown';
  import type { Dnd5eCharacter } from './character';
  import { origins, MAX_USES, featureKey, type Feature } from './features';
  import { sheetHost, sheetRef } from '../../renderer/lib/sheetusage.svelte';
  import UsageCounter from '../../renderer/lib/UsageCounter.svelte';
  import { featureMatch, type featureGroups, type ResourceControls } from './features';

  let { card, groups, resources, controls, focus, editable, stats }: {
    editable: boolean;
    stats: Dnd5eCharacter;
    card: Card;
    groups: ReturnType<typeof featureGroups>;
    resources: RoomDetails['resources'];
    controls?: ResourceControls;
    focus?: { key: string };
  } = $props();

  const hostOf = sheetHost();
  const refOf = sheetRef();
  let draft = $state<Feature>();
  let original = $state<string>();
  let saving = $state(false);
  let failed = $state(false);
  function edit(key?: string) {
    const row = stats.featureList?.find(f => featureKey(f.id) === key);
    original = JSON.stringify(row);
    draft = row ? { ...row } : { id: crypto.randomUUID(), origin: 'class', name: '', description: '' };
    failed = false;
  }
  async function save() {
    const ref = refOf?.();
    if (!editable || !ref || saving || !draft?.name.trim()) return;
    const row = { ...draft, name: draft.name.trim() };
    if (row.uses == null) delete row.uses;
    const rows = stats.featureList ?? [];
    const current = rows.find(f => f.id === row.id);
    if (JSON.stringify(current) !== original) { failed = true; return; }
    const featureList = current ? rows.map(f => f.id === row.id ? row : f) : [...rows, row];
    saving = true;
    try {
      failed = !(await window.api.updateSheetStats({ ...ref }, stats, { ...stats, featureList }));
      if (!failed) { draft = undefined; query = ''; opened[featureKey(row.id)] = true; }
    } catch { failed = true; }
    finally { saving = false; }
  }
  let query = $state('');
  let opened = $state<Record<string, boolean>>({});
  let result = $state<HealthResult | 'pending'>();
  const busy = $derived(controls?.busy || result === 'pending');
  const matches = $derived(groups.map(group => ({
    ...group, rows: group.rows.filter(row => featureMatch(query, group.title, row.name, row.description)),
  })).filter(group => group.rows.length));
  const remote = $derived(resources.map((row, i) => ({ ...row, index: i }))
    .filter(row => featureMatch(query, row.name, 'LSS', t('dnd.room.resources'))));

  $effect(() => {
    if (focus) {
      query = '';
      opened[focus.key] = true;
    }
  });

  async function send(command: ResourceCommand) {
    if (!controls || busy) return;
    result = 'pending';
    try { result = await controls.send(command); }
    catch { result = 'unknown'; }
  }
</script>

<input disabled={!!draft} class="find" type="search" bind:value={query} aria-label={t('dnd.feature.search')} placeholder={t('dnd.feature.search')} />
{#if editable && !draft}
  <button class="btn add" onclick={() => edit()}>+ {t('dnd.feature.add')}</button>
{:else if editable && draft && !original}
  {@render editor()}
{/if}
{#snippet editor()}
  {#if draft}
    <form onsubmit={event => { event.preventDefault(); void save(); }}>
      <input required aria-label={t('dnd.feature.name')} placeholder={t('dnd.feature.name')} bind:value={draft.name} />
      <select aria-label={t('dnd.feature.origin')} bind:value={draft.origin}>
        {#each origins as origin}<option value={origin}>{t(`dnd.feature.${origin}`)}</option>{/each}
      </select>
      <label>{t('dnd.feature.limit')} <input type="number" placeholder="∞" min="1" max={MAX_USES} step="1" bind:value={draft.uses} /></label>
      <Recovery feature={draft} set={value => { if (draft) draft.recovery = value; }} />
      <textarea rows="4" placeholder={t('dnd.feature.description')} aria-label={t('dnd.feature.description')} bind:value={draft.description}></textarea>
      <button class="btn primary" disabled={saving || !draft.name.trim()}>{t('best.save')}</button>
      <button class="btn" type="button" disabled={saving} onclick={() => draft = undefined}>{t('dnd.room.cancel')}</button>
      {#if failed}<small role="alert">{t('dnd.sh.failed')}</small>{/if}
    </form>
  {/if}
{/snippet}
{#if remote.length}
  <h4>{t('dnd.room.resources')}</h4>
  {#each remote as row (row.index)}
    {@const resourceId = controls?.ids[row.index]}
    {@const adjust = resourceId && controls?.actions.includes('resource.current.adjust')}
    {@const reset = resourceId && controls?.actions.includes('resource.current.reset') && row.max != null}
    <div class="line" data-jump={'resource-' + row.index}>
      <strong>{row.name}</strong>
      <span>{row.current}{row.max == null ? '' : ' / ' + row.max}</span>
      {#if editable}<small class="faint">{adjust || reset ? 'LSS' : t('dnd.room.reading')}</small>{/if}
      {#if resourceId && adjust}
        <button class="btn" aria-label={t('pack.counterSpend', { name: row.name })} disabled={busy || row.current <= 0}
          onclick={() => send({ type: 'resource.current.adjust', resourceId, delta: -1 })}>−</button>
        <button class="btn" aria-label={t('pack.counterRestore', { name: row.name })} disabled={busy || (row.max != null && row.current >= row.max)}
          onclick={() => send({ type: 'resource.current.adjust', resourceId, delta: 1 })}>+</button>
      {/if}
      {#if resourceId && reset}
        <button class="btn" disabled={busy || row.current === row.max}
          onclick={() => send({ type: 'resource.current.reset', resourceId })}>{t('dnd.room.reset')}</button>
      {/if}
    </div>
  {/each}
  {#if result}<small role="status">{t(`dnd.room.${result}`)}</small>{/if}
{/if}
{#each matches as group}
  <h4>{group.title}</h4>
  {#each group.rows as row (row.key)}
    {@const expanded = opened[row.key] ?? !!query.trim()}
    <section data-jump={row.key}>
      <div class="line">
        {#if row.description}
          <button class="name" aria-expanded={expanded} onclick={() => opened[row.key] = !expanded}>
            <span aria-hidden="true">{expanded ? '▾' : '▸'}</span> {row.name}
          </button>
        {:else}
          <strong>{row.name}</strong>
        {/if}
        {#if editable && row.key.startsWith('feature:')}
          <button class="btn" disabled={!!draft} onclick={() => edit(row.key)}>{t('best.edit')}</button>
        {/if}
        {#if row.uses}
          <UsageCounter {card} host={hostOf()} counterKey={row.key} name={row.name} counter={{ limit: row.uses }} showLimit />
        {/if}
      </div>
      {#if editable && draft && featureKey(draft.id) === row.key}
        {@render editor()}
      {:else if expanded && row.description}
        <div class="text">{@html markdown(row.description)}</div>
      {/if}
    </section>
  {/each}
{/each}
{#if !draft && !matches.length && !remote.length}<p>{t('dnd.feature.empty')}</p>{/if}

<style>
  .add { margin-top: 8px; }
  form { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block: 8px; }
  form > input { flex: 1; min-width: 120px; }
  form label input { width: 76px; }
  textarea { width: 100%; }
  .find {
    width: 100%; margin-top: 6px; min-height: 34px; padding: 6px 10px;
    color: var(--text-normal); background: var(--bg-primary); border: 1px solid var(--border); border-radius: var(--radius-s);
  }
  .find::placeholder { color: var(--text-muted); }
  .find:focus { outline: 1px solid var(--accent); }
  h4 { margin: 16px 0 6px; color: var(--text-muted); }
  .line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; border-top: 1px solid var(--border); padding: 5px 0; font-variant-numeric: tabular-nums; }
  strong, .name { flex: 1 1 100px; overflow-wrap: anywhere; min-width: 0; }
  .name { background: transparent; color: var(--text-normal); border: none; text-align: left; font: inherit; font-weight: 600; cursor: pointer; padding: 5px 0; }
  .name span { color: var(--accent-hover); }
  .name:hover { background: var(--accent-soft); }
  .text { margin: 0 0 12px; overflow-wrap: anywhere; line-height: 1.5; }
  .text :global(p) { margin: 4px 0; }
  small { color: var(--text-muted); }
  :global(main > .sheet) .line .btn { min-width: 42px; min-height: 42px; justify-content: center; }
  :global(main > .sheet) .name { min-height: 42px; }
  :global(main > .sheet) .find { min-height: 42px; font-size: 16px; }
</style>
