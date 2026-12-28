<script lang="ts">
  import { isCharacter } from './character';
  import DeathSaves from './DeathSaves.svelte';
  import RoomActions from './RoomActions.svelte';
  import HpCells from '../HpCells.svelte';
  import HpAdjust from '../HpAdjust.svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { dispatch } from '../../renderer/lib/store.svelte';
  import type { Combatant } from '../../modules/initiative/types';
  import type { CombatCommand, HealthResult } from '../../shared/lssRoom';
  import { trackerHealth } from './lssRoom';
  import { room } from './roomStore';

  let { c, head = false }: { c?: Combatant; head?: boolean } = $props();
  async function setMax(hpMax: number) {
    if (!c?.card) return false;
    const ref = { ...c.card };
    const card = await window.api.getCard(ref);
    if (!card || !isCharacter(card.stats)) return false;
    return window.api.updateSheetStats(ref, card.stats, { ...card.stats, hpMax });
  }
  const target = $derived(c && $room?.targets?.[c.id]);
  const member = $derived(target ? $room?.members.find(m => m.id === target) : undefined);
  const current = $derived($room?.status === 'live' && member?.freshness === 'current');
  const more = $derived(current && member?.actions?.some(type =>
    type === 'hp.temp.set' || (['resource.current.adjust', 'resource.current.reset'].includes(type) && member.details?.resources.some(r => r.id))));
  let result = $state<{target: string; status: HealthResult | 'pending'; amount: CombatCommand}>();
  const outcome = $derived(result && result.target === target ? result : undefined);
  const { busy, ready, status } = $derived(trackerHealth($room, member, outcome?.status));
  const page = $derived($room?.sheetWindows?.find(p => p.id === target));
  const locked = $derived(!ready && status === 'unavailable');
  async function send(amount: CombatCommand) {
    if (!c || !target || busy || !current) return;
    const id = target;
    result = { target: id, amount, status: 'pending' };
    let status: HealthResult;
    try { status = await window.api.lssHealth(c.id, id, amount); }
    catch { status = 'unknown'; }
    if (result?.target === id) result = { target: id, amount, status };
  }
</script>

{#snippet belowHp()}
  {#if c && !head && c.hp === 0 && c.side === 'party'}
    <DeathSaves {c} linked={!!target} />
  {/if}
{/snippet}

{#if !c || head || !target}
  <HpCells {c} {head} {belowHp} setMax={c?.tempHp !== undefined ? setMax : undefined} localLabel={$room?.write ? t('dnd.room.sgOnly') : ''} />
{:else}
  <td class="health">
    {#snippet hitPoints()}
      <strong class:low={c.hp !== null && c.maxHp !== null && c.hp <= c.maxHp / 2}>{c.hp ?? '—'}/{c.maxHp ?? '—'}</strong>
      {#if member && member.temp}<span> +{member.temp}</span>{/if}
    {/snippet}
    {#if more && member}
      {#key member.id}
        <RoomActions trigger={hitPoints} {member} {busy} status={busy ? 'pending' : outcome?.status} {send} />
      {/key}
    {:else}
      {@render hitPoints()}
      {#if locked}<small class="warn">{t('dnd.room.locked')}</small>{/if}
    {/if}
    {@render belowHp()}
  </td>
  <td class="delta">
    {#key target}
      <HpAdjust name={c.name + ' · LSS'} integer disabled={!ready || busy} damage={!!member?.damage} heal={!!member?.heal} apply={send} />
    {/key}
    {#if status}
      <small role="status" class:warn={!['saved','unchanged','pending','updating','connecting','delayed'].includes(status)}>
        {#if status === 'saved' && typeof outcome?.amount === 'number'}{outcome.amount > 0 ? '+' : ''}{outcome.amount} · {/if}{t(`dnd.room.${status}`)}
      </small>
    {/if}
    {#if (locked || status === 'unavailable' || status === 'updating') && member && /^[a-f0-9]{24}$/i.test(member.id)}
      <button class="btn" onclick={() => window.api.lssSheetWindow(member!.id, page?.phase === 'failed' ? 'reload' : 'open')}>
        {t(page?.phase === 'failed' ? 'dnd.room.sheetReload' : page ? 'dnd.room.sheetShow' : 'dnd.room.sheetOpen')}
      </button>
    {/if}
  </td>
  <td>
    <input type="text" inputmode="numeric" value={c.ac ?? ''} placeholder="—" title={t('dnd.room.sgOnly')}
      onchange={e => {
        const value = e.currentTarget.value.trim();
        if (c) dispatch('initiative', 'update', { id: c.id, changes: { ac: value && Number.isFinite(Number(value)) ? Number(value) : null } });
      }} />
  </td>
{/if}

<style>
  .health { white-space: nowrap; font-variant-numeric: tabular-nums; }
  small { display: block; color: var(--text-muted); font-size: 11px; }
  .delta small { width: 120px; white-space: normal; }
  .warn, .low { color: var(--danger); }
  input { min-width: 40px; text-align: center; }
</style>
