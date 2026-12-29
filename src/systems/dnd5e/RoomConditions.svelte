<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Lock, X, ListPlus } from '@lucide/svelte';
  import type { Combatant } from '../../modules/initiative/types';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { peekEntry } from '../../renderer/lib/entry/peek.svelte';
  import { lssConditions, type HealthResult, type SheetAction } from '../../shared/lssRoom';
  import CombatEffects from './CombatEffects.svelte';
  import { conditionEntry } from './conditions';
  import { coldSheet, conditionNotice } from './lssRoom';
  import { room } from './roomStore';

  let { c, local, picker }: { c: Combatant; local: Snippet; picker: Snippet } = $props();
  const target = $derived($room?.conditionTargets?.[c.id]);
  const member = $derived($room?.status === 'live' ? $room.members.find(m => m.id === target && m.freshness === 'current') : undefined);
  const conditions = $derived(member?.details?.conditions);
  const level = $derived(member?.details?.exhaustion);
  const can = (type: SheetAction['type']) => !!$room?.write && !!member?.actions?.includes(type);
  const adjust = $derived(level != null && can('exhaustion.adjust'));
  const add = $derived(conditions != null && can('condition.add'));
  const options = $derived(lssConditions.filter(id => !conditions?.some(item => item.id === id)));
  let result = $state<{ id: string; status: HealthResult | 'pending' }>();
  const status = $derived(result?.id === target ? result?.status : undefined);
  const notice = $derived(conditionNotice($room, c.id, add || adjust, status));
  const busy = $derived(status === 'pending' || (!!target && $room?.pending?.includes(target)));

  async function send(command: SheetAction) {
    if (!target || busy || !can(command.type)) return;
    const id = target;
    result = { id, status: 'pending' };
    let next: HealthResult;
    try { next = await window.api.lssHealth(c.id, id, command); }
    catch { next = 'unknown'; }
    if (result?.id === id) result = { id, status: next };
  }

  function choose(select: HTMLSelectElement) {
    const value = select.value;
    select.value = '';
    if (value === 'exhaustion' && adjust && level === 0) {
      void send({ type: 'exhaustion.adjust', delta: 1 });
    } else {
      const condition = options.find(id => id === value);
      if (condition && add) void send({ type: 'condition.add', condition });
    }
  }
</script>

<div class="effects">
  {#if $room && (!target || (add && options.length) || (adjust && !level))}
    <span class="combat-icon picker" data-tip={t('init.addCondition') + (target ? ' · LSS' : '')}>
      <ListPlus size={18} />
      {#if !target}
        {@render picker()}
      {:else}
        <select disabled={busy} aria-label={t('init.addCondition') + ' · ' + c.name} value="" onchange={e => choose(e.currentTarget)}>
          <option value="">+</option>
          {#if add}
            {#each options as id}<option value={id}>{t(`dnd.cond.${id}`)}</option>{/each}
          {/if}
          {#if adjust && !level}<option value="exhaustion">{t('dnd.cond.exhaustion')} 1</option>{/if}
        </select>
      {/if}
    </span>
  {/if}
  <CombatEffects {c} {member} {target} />
</div>
{#if !$room}
  <small>…</small>
{:else if !target}
  {@render local()}
{:else}
  {#each conditions ?? [] as item (item.id)}
    {@const name = t(`dnd.cond.${item.id}`)}
    <span class="chip remote">
      <button title={t('init.condHint')} onclick={() => peekEntry(conditionEntry(name))}>{name}</button>
      {#if item.locked}
        <span title={t('dnd.room.lockedCondition')}><Lock size={11} /></span>
      {:else}
        <button disabled={busy || !can('condition.remove')} title={t('init.condOff') + ' · LSS · ' + name}
          onclick={() => send({ type: 'condition.remove', condition: item.id })}><X size={12} /></button>
      {/if}
    </span>
  {/each}
  {#if level}
    <span class="chip remote">
      <button title={t('init.condHint')} onclick={() => peekEntry(conditionEntry(t('dnd.cond.exhaustion')))}>{t('dnd.cond.exhaustion')}</button>
      <button disabled={busy || !adjust} title={t('init.condLess')} onclick={() => send({ type: 'exhaustion.adjust', delta: -1 })}>−</button>
      {level}
      <button disabled={busy || !adjust || level >= 6} title={t('init.condMore')} onclick={() => send({ type: 'exhaustion.adjust', delta: 1 })}>+</button>
    </span>
  {/if}
  {#if notice && !(notice === 'reading' && coldSheet($room, member))}
    <small role="status" title={notice === 'locked' ? t('dnd.room.unavailable') : undefined}>
      {notice === 'reading' ? 'LSS · ' : ''}{t(`dnd.room.${notice}`)}
    </small>
  {/if}
{/if}


<style>
  .chip { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 3px; margin: 1px 2px; padding: 2px 6px; border-radius: 10px; background: var(--bg-active); font-size: 11px; }
  .remote { background: var(--accent-soft); }
  small { color: var(--text-muted); }
  button { display: inline-flex; align-items: center; background: none; padding: 0 1px; border: 0; color: inherit; font: inherit; cursor: pointer; }
  button:enabled:hover { text-decoration: underline dotted; }
  button:disabled { opacity: .5; cursor: default; }
  .effects { display: flex; align-items: center; gap: 4px; width: max-content; }
  .effects :global(.combat-icon) {
    position: relative; display: inline-grid; place-items: center; width: 30px; height: 30px;
    box-sizing: border-box; padding: 0; border-radius: var(--radius-s); border: 1px solid var(--border);
    color: var(--text-muted); background: var(--bg-primary); cursor: pointer;
  }
  .picker :global(select) { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .effects :global(.combat-icon:is(:hover, :focus-within)) { color: var(--accent); border-color: var(--accent); }
  .effects :global(.combat-icon[aria-pressed=true]) { color: var(--on-accent); border-color: var(--accent); background: var(--accent); }
  .effects :global(.combat-icon:disabled), .picker:has(:disabled) { opacity: .55; cursor: default; }
  .effects :global(.combat-icon:is(:hover, :focus-visible, :has(:focus-visible)))::after {
    content: attr(data-tip); position: absolute; bottom: calc(100% + 5px); right: -12px;
    width: max-content; max-width: 210px; white-space: normal; font-size: 12px; line-height: 1.4;
    padding: 5px 8px; border-radius: var(--radius-s); color: var(--text-normal); background: var(--bg-primary);
    border: 1px solid var(--border); box-shadow: 0 2px 8px #0003; z-index: 5; pointer-events: none;
  }
  [role="status"] { display: block; min-width: 90px; font-size: 11px; }
</style>
