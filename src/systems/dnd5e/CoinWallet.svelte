<script lang="ts">
  import { Minus, Plus } from '@lucide/svelte';
  import { sheetHost, sheetRef } from '../../renderer/lib/sheetusage.svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { differences, reconcile, reportedCoins } from './wallet';
  import { coinTypes, type Dnd5eCharacter } from './character';

  let { stats, linked, lssCoins }: { stats: Dnd5eCharacter; linked: boolean; lssCoins?: Record<string, number> } = $props();
  const coins = $derived(stats.coins);
  const refOf = sheetRef();
  const ref = $derived(refOf?.());
  const reported = $derived(reportedCoins(lssCoins));
  const conflicts = $derived(differences(stats, reported));
  const hostOf = sheetHost();
  const host = $derived(hostOf());
  const editable = $derived(!host?.view && (host?.player ? !!host.inventory : !!ref && ref.scope !== 'srd'));
  let selected = $state<typeof coinTypes[number]>('gp');
  let amount = $state<number | undefined>(1);
  let pending = $state(false);
  let failed = $state(false);
  const valid = $derived(amount !== undefined && Number.isInteger(amount) && amount >= 1 && amount <= 999999);
  const balance = $derived(coins?.[selected] ?? 0);
  const unit = $derived(t(`dnd.coinShort.${selected}`));

  async function change(sign: number) {
    if (!editable || pending || !valid || !amount) return;
    pending = true;
    try {
      const action = { type: 'inventoryCoins', wallet: 'sg', coin: selected, delta: sign * amount } as const;
      failed = !(host?.player ? await host.inventory?.(action)
        : ref && await window.api.updateInventory({ ...ref }, action));
      if (!failed) amount = 1;
    } catch {
      failed = true;
    } finally {
      pending = false;
    }
  }

  async function resolve(accept: boolean) {
    if (!editable || host?.player || !ref || pending) return;
    pending = true;
    try {
      failed = !(await window.api.updateSheetStats({ ...ref }, stats, reconcile(stats, reported, accept)));
    } catch { failed = true; }
    finally { pending = false; }
  }
</script>

<section data-jump="coins">
  <h3>{t('dnd.ce.coins')}</h3>
  <div class="wallet">
    {#each coinTypes as coin}
      {#if editable}
        <button aria-pressed={selected === coin} disabled={pending} onclick={() => { selected = coin; failed = false; }}>
          <b>{coins?.[coin] ?? 0}</b>{t(`dnd.coinShort.${coin}`)}
        </button>
      {:else}
        <span><b>{coins?.[coin] ?? 0}</b>{t(`dnd.coinShort.${coin}`)}</span>
      {/if}
    {/each}
  </div>
  {#if editable}
    <div class="adjust">
      <button class="btn" aria-label={t('dnd.bag.spend', { n: amount ?? 0, coin: unit })} disabled={pending || !valid || balance < (amount ?? 0)} onclick={() => change(-1)}><Minus size={20}/></button>
      <input aria-label={t('pack.inventoryQuantity') + ' · ' + unit} type="number" inputmode="numeric" min="1" max="999999" step="1" disabled={pending} bind:value={amount}/>
      <strong>{unit}</strong>
      <button class="btn" aria-label={t('dnd.bag.receive', { n: amount ?? 0, coin: unit })} disabled={pending || !valid} onclick={() => change(1)}><Plus size={20}/></button>
    </div>
    {#if failed}<p role="status">{t('dnd.bag.error')}</p>{/if}
  {/if}
  {#if linked && editable}
    <small>{t('dnd.bag.local')}</small>
    {#if !host?.player && conflicts.length}
      <div class="lss-balance">
        <strong>{t('dnd.bag.changed')}</strong>
        {#each conflicts as coin}
          <span>{coins?.[coin] ?? 0} → {reported[coin]} {t(`dnd.coinShort.${coin}`)}</span>
        {/each}
        <button class="btn" disabled={pending} onclick={() => resolve(false)}>{t('dnd.bag.keep')}</button>
        <button class="btn" disabled={pending} onclick={() => resolve(true)}>{t('dnd.bag.accept')}</button>
      </div>
    {/if}
  {/if}
</section>

<style>
  section { margin-bottom: 12px; font-variant-numeric: tabular-nums; }
  h3 { font-size: 13px; margin: 12px 0 6px; }
  .lss-balance { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 12px; font-size: 13px; color: var(--text-muted); }
  .wallet { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }
  .wallet > * { appearance: none; background: var(--bg-secondary); text-align: center; padding: 6px 2px; font-size: 12px; color: var(--text-muted); border: 1px solid var(--border); border-radius: 7px; }
  b { display: block; font-size: 16px; color: var(--text-normal); overflow-wrap: anywhere; }
  .wallet [aria-pressed=true] { border-color: var(--accent); background: var(--accent-soft); color: var(--text-normal); }
  .adjust { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
  .adjust button { min-width: 46px; height: 44px; justify-content: center; }
  input { flex: 1; min-width: 0; height: 44px; text-align: center; font-size: 16px; }
  [role=status] { color: var(--danger); }
</style>
