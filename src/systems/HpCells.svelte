<!-- Трекер инициативы: ячейки строки участника — хиты, урон и лечение, защита (КД в D&D; head — заголовки столбцов).
     The labels are the tracker's fields of the adventure's system: a plugin's tracker (D&D) or the generic one. -->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import HpAdjust from "./HpAdjust.svelte";
  import { t } from '../renderer/lib/i18n.svelte';
  import { dispatch, store } from '../renderer/lib/store.svelte';
  import type { Combatant } from '../modules/initiative/types';
  import { currentSystem } from '../shared/adventures';
  import { systemOf } from '.';

  let { c, head = false, localLabel = '', setMax, belowHp }: { belowHp?: Snippet; setMax?: (max: number) => Promise<boolean>; c?: Combatant; head?: boolean; localLabel?: string } = $props();

  const fields = $derived(systemOf(currentSystem(store.state.adventures)).tracker.fields);
  const hp = $derived(fields.find((f) => f.key === 'hp'));
  const ac = $derived(fields.find((f) => f.key === 'ac'));

  const num = (v: string) => (v.trim() === '' || isNaN(Number(v)) ? null : Number(v));
  const update = (c: Combatant, changes: Partial<Omit<Combatant, 'id'>>) => dispatch('initiative', 'update', { id: c.id, changes });

</script>

{#if head}
  <th class="c-hp">{hp?.label}</th>
  <th class="c-dmg" title={t('sys.tr.dmgHint')}>{t('sys.tr.damage')} / {t('sys.tr.heal')}</th>
  <th class="c-ac" title={ac?.title}>{ac?.label}</th>
{:else if c}
  <td class="c-hp">
    {#if c.maxHp !== null}
      <span class:low={c.hp !== null && c.hp <= c.maxHp / 2}>{c.hp ?? '—'}</span><span class="faint">/</span><input
        class="max"
        type="text"
        inputmode="numeric"
        value={c.maxHp}
        title={hp?.title}
        onchange={async e => {
          const input = e.currentTarget;
          const maxHp = num(input.value);
          if (!setMax) return update(c, { maxHp, hp: Math.min(c.hp ?? 0, maxHp ?? Infinity) });
          if (!maxHp || maxHp < 1 || !Number.isSafeInteger(maxHp) || !(await setMax(maxHp).catch(() => false)))
            input.value = String(c.maxHp);
        }}
      />
    {:else}
      <input class="max" type="text" inputmode="numeric" placeholder="—" title={hp?.title} onchange={(e) => update(c, { maxHp: num(e.currentTarget.value), hp: num(e.currentTarget.value) })} />
    {/if}
    {#if c.tempHp}<small class="temp">+{c.tempHp} {t('dnd.room.temp')}</small>{/if}
    {@render belowHp?.()}
    {#if localLabel}<small class="faint">{localLabel}</small>{/if}
  </td>
  <td class="c-dmg">
    <HpAdjust integer={c.tempHp !== undefined} name={c.name} disabled={c.maxHp === null} apply={amount => dispatch('initiative', 'changeHp', { id: c!.id, amount })} />
  </td>
  <td class="c-ac">
    <input type="text" inputmode="numeric" value={c.ac ?? ''} placeholder="—" onchange={(e) => update(c, { ac: num(e.currentTarget.value) })} />
  </td>
{/if}

<style>
  .c-hp {
    width: 110px;
    white-space: nowrap;
  }
  .c-hp .max {
    width: 48px;
  }
  .temp { color: var(--text-normal); }
  .c-hp .faint { white-space: normal; }
  small { display: block; font-size: 11px; }
  .low {
    color: var(--danger);
  }
  .c-dmg { width: 120px; white-space: nowrap; }
  .c-ac {
    width: 50px;
  }
  .c-ac input {
    min-width: 40px;
    text-align: center;
  }
</style>
