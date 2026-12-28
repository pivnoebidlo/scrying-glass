<script lang="ts">
  import { t } from '../../renderer/lib/i18n.svelte';
  import type { SheetHealth } from '../../renderer/lib/sheetusage.svelte';
  import type { HealthAction } from '../../shared/health';
  import HpAdjust from '../HpAdjust.svelte';

  let { name, health, editMax }: { name: string; health: SheetHealth; editMax?: () => void } = $props();
  let temp = $state<number>();
  let before = $state<number>();
  let busy = $state(false);
  let failed = $state(false);

  async function send(action: HealthAction) {
    if (busy) return;
    busy = true;
    try {
      failed = !(await health.change(action));
      if (action.type === 'setTempHp') temp = before = undefined;
    } catch { failed = true; }
    finally { busy = false; }
  }
</script>

<section aria-label={t('dnd.sh.hp')}>
  <div class="row">
    <strong>{t('dnd.sh.hp')} · {health.current}/{#if editMax}<button class="max" title={t('dnd.ce.maxHp')} onclick={editMax}>{health.max}</button>{:else}{health.max}{/if}</strong>
    <HpAdjust {name} integer disabled={busy} apply={amount => send({ type: 'adjustHp', amount })} />
  </div>
  <div class="bar"><i style:width={100 * health.current / health.max + '%'}></i></div>
  <form class="row" onsubmit={event => {
    event.preventDefault();
    if (temp != null) void send({ type: 'setTempHp', amount: temp, before: before ?? health.temp });
  }}>
    <label>{t('dnd.room.temp')} · {health.temp}
      <input type="number" inputmode="numeric" min="0" max="999999" step="1" required placeholder="0"
        disabled={busy} bind:value={temp} oninput={e => before = e.currentTarget.value ? before ?? health.temp : undefined} />
    </label>
    <button class="btn" disabled={busy || temp == null || temp === health.temp}>{t('dnd.room.replace')}</button>
  </form>
  {#if failed}<small role="alert">{t('dnd.health.failed')}</small>{/if}
</section>

<style>
  section { margin-bottom: 12px; font-variant-numeric: tabular-nums; }
  .row, label { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; justify-content: space-between; }
  label { flex: 1; }
  input { width: 76px; }
  .max { color: var(--accent); font: inherit; background: transparent; padding: 0 2px; border: 0; border-bottom: 1px dotted currentColor; cursor: pointer; }
  .bar { height: 5px; background: var(--bg-active); border-radius: 4px; overflow: hidden; margin: 8px 0; }
  i { display: block; height: 100%; background: var(--accent); }
  small { color: var(--danger); }
  @media (pointer: coarse), (max-width: 560px) {
    section :global(.adjust) { grid-template-columns: 44px 54px 44px; }
    section :global(.btn), section :global(input) { min-height: 44px; font-size: 16px; }
  }
</style>
