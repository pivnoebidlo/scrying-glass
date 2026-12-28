<script lang="ts">
  import { t } from '../renderer/lib/i18n.svelte';
  import { hpAmount } from './hpAmount';

  let { name, apply, disabled = false, damage = true, heal = true, integer = false }: {
    name: string;
    apply: (amount: number) => void;
    disabled?: boolean;
    damage?: boolean;
    heal?: boolean;
    integer?: boolean;
  } = $props();

  let raw = $state('');
  let error = $state('');
  function submit(direction?: -1 | 1) {
    if (disabled || (!direction && !raw.trim())) return;
    const amount = hpAmount(raw, direction, integer);
    if (amount === undefined) {
      error = t(integer ? 'sys.tr.integer' : 'sys.tr.number');
      return;
    }
    if (amount > 0 ? !heal : !damage) {
      error = t('sys.tr.blocked');
      return;
    }
    raw = error = '';
    apply(amount);
  }
  function label(direction: -1 | 1) {
    const amount = hpAmount(raw, direction, integer);
    return [t(direction < 0 ? 'sys.tr.damage' : 'sys.tr.heal'), amount && Math.abs(amount), name].filter(Boolean).join(' · ');
  }
</script>

<div class="adjust">
  <button type="button" class="btn" disabled={disabled || !damage} title={label(-1)} aria-label={label(-1)} onclick={() => submit(-1)}>−</button>
  <input type="text" inputmode={integer ? 'numeric' : 'decimal'} placeholder="1" bind:value={raw}
    {disabled} title={t('sys.tr.dmgHint')} aria-label={name + ' · ' + t('sys.tr.dmgHint')} aria-invalid={!!error}
    oninput={() => error = ''}
    onkeydown={e => {
      if (e.isComposing) return;
      if (e.key === 'Enter' && !e.repeat) submit();
      if (e.key === 'Escape') raw = error = '';
    }} />
  <button type="button" class="btn" disabled={disabled || !heal} title={label(1)} aria-label={label(1)} onclick={() => submit(1)}>+</button>
</div>
{#if error}<small role="alert">{error}</small>{/if}

<style>
  .adjust { display: grid; grid-template-columns: 28px 46px 28px; gap: 3px; align-items: center; }
  .adjust .btn { height: 28px; padding: 0; justify-content: center; font-size: 18px; font-weight: 600; }
  .adjust .btn:enabled:is(:hover, :focus-visible) { border-color: var(--accent); }
  .adjust input { min-width: 0; height: 28px; text-align: center; border-color: var(--border) !important; }
  .adjust input:focus { border-color: var(--accent) !important; }
  small { display: block; width: 108px; color: var(--danger); white-space: normal; }
</style>
