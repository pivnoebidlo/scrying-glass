<script lang="ts">
  import { t } from './i18n.svelte';
  import { peekEntry } from './entry/peek.svelte';
  import { systemOf } from '../../systems';
  import { levelOf, type ConditionEdit } from '../../modules/initiative/conditions';

  let { system, active, change, entries }: {
    system: string; active: string[]; entries?: string[];
    change?: (edit: ConditionEdit) => Promise<boolean>;
  } = $props();
  const rules = $derived(systemOf(system).tracker.conditions);
  const choices = $derived(rules.list.filter(name => !active.some(c => (levelOf(c, rules)?.name ?? c) === name)));
  let draft = $state('');
  let busy = $state(false);
  let failed = $state(false);
  async function send(type: ConditionEdit['type'], name: string) {
    if (!change || busy || !name) return;
    busy = true;
    try {
      failed = !(await change({ type, name }));
      if (!failed && type === 'addCondition') draft = '';
    } catch { failed = true; }
    finally { busy = false; }
  }
</script>

<section aria-label={rules.label}>
  <strong>{rules.label}</strong>
  {#if change && rules.free}
    <form onsubmit={e => { e.preventDefault(); void send('addCondition', draft.trim()); }}>
      <input bind:value={draft} maxlength="120" disabled={busy} placeholder={rules.add ?? t('init.aspect')} aria-label={rules.label} list="sheet-condition-options" />
      {#if choices.length}<datalist id="sheet-condition-options">{#each choices as c}<option value={c}></option>{/each}</datalist>{/if}
      <button class="btn" disabled={busy || !draft.trim()} aria-label={t('init.addCondition')}>+</button>
    </form>
  {:else if change && choices.length}
    <select disabled={busy} aria-label={t('init.addCondition')} onchange={e => {
      const name = e.currentTarget.value;
      e.currentTarget.value = '';
      void send('addCondition', name);
    }}>
      <option value="">+ {t('init.addCondition')}</option>
      {#each choices as name}<option value={name}>{name}</option>{/each}
    </select>
  {/if}
  {#if active.length}
    <div class="chips">
      {#each active as name}
        {@const level = levelOf(name, rules)}
        {@const names = entries ? (entries.includes(name) ? [name] : []) : rules.entry?.(name) ?? []}
        <span>
          {#if names.length}
            <button class="link" title={t('init.condHint')} onclick={() => peekEntry(names)}>{name}</button>
          {:else}{name}{/if}
          {#if change}
            {#if level}
              <button disabled={busy} aria-label={t('init.condLess') + ' · ' + name} onclick={() => send('lowerCondition', name)}>−</button>
              <button disabled={busy} aria-label={t('init.condMore') + ' · ' + name} onclick={() => send('raiseCondition', name)}>+</button>
            {/if}
            <button disabled={busy} aria-label={t('init.condOff') + ' · ' + name} onclick={() => send('removeCondition', name)}>×</button>
          {/if}
        </span>
      {/each}
    </div>
  {/if}
  {#if failed}<small role="alert">{t('init.condFailed')}</small>{/if}
</section>

<style>
  section, form, .chips, span { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  section { margin: 8px 0 14px; justify-content: space-between; font-size: 13px; }
  form, select, input { max-width: 100%; }
  input { flex: 1; min-width: 0; }
  .chips, small { flex-basis: 100%; }
  span { border-radius: var(--radius-m); background: var(--accent-soft); padding: 2px 6px; overflow-wrap: anywhere; max-width: 100%; }
  span button { cursor: pointer; color: inherit; background: transparent; padding: 4px; font: inherit; border: 0; min-width: 24px; }
  .link { text-decoration: underline dotted; text-underline-offset: 3px; overflow-wrap: anywhere; }
  span button:hover { color: var(--accent); }
  small { color: var(--danger); }
  @media (pointer: coarse), (max-width: 560px) {
    button, select, input { min-height: 44px; min-width: 44px; font-size: 16px; }
    span button { min-width: 40px; }
  }
</style>
