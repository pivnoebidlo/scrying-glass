<script lang="ts">
  import type { Card } from '../../shared/cards';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { linkedId, usesRoomConditions } from '../../shared/lssRoom';
  import { room } from './roomStore';
  import { dict } from './stats';
  import { coldSheet, roomStats, sheetAccess, sheetComparison, sheetResourceId } from './lssRoom';
  import type { Dnd5eCharacter } from './character';
  import type { ResourceControls } from './features';
  import RoomDiagnostics from './RoomDiagnostics.svelte';
  import RoomActions from './RoomActions.svelte';
  import type { CombatCommand, HealthResult } from '../../shared/lssRoom';
  import GmConditions from '../../renderer/lib/GmConditions.svelte';
  import CharacterSheet from './CharacterSheet.svelte';

  let { card }: { card: Card<Dnd5eCharacter> } = $props();
  const member = $derived($room?.members.find(m => m.id === linkedId(card)));
  const access = $derived(sheetAccess($room, member, card.roomPaused));
  const cold = $derived(!card.roomPaused && coldSheet($room, member));
  // Prepare once on entering a linked GM sheet, not on subsequent roster updates
  // or when the inactivity timer closes a background window.
  let entered = $state('');
  $effect(() => {
    if (!member || card.roomPaused || !$room?.onDemand?.includes(member.id)) return;
    if (entered === member.id) return;
    entered = member.id;
    void window.api.lssSheetWindow(member.id, 'prepare');
  });
  const live = $derived(access.live);
  const commands = $derived(access.commands);
  const changes = $derived(live ? sheetComparison(card.stats, live).filter(row => row.remote !== row.local) : []);
  const labels = $derived({
    ...dict(card.lang).abilities, ac: t('dnd.ac'), hpMax: t('dnd.ce.maxHp'),
    speed: t('dnd.sh.speed'), initiative: t('dnd.sh.initiative'),
  });
  const allowed = $derived(access.allowed.map(key => t(`dnd.access.${key}`)));
  const shown = $derived(live ? { ...card, stats: roomStats(live, card.stats) } : card);
  const resourceControls = $derived.by((): ResourceControls | undefined => {
    const source = live;
    if (!source || !access.writable) return;
    return {
      busy: access.busy,
      actions: source.actions ?? [],
      ids: source.details?.resources.map(r => sheetResourceId(r.id)) ?? [],
      send: command => window.api.lssSheetCommand(card.id, source.id, command),
    };
  });
  let result = $state<HealthResult | 'pending'>();
  async function send(command: CombatCommand) {
    if (!live || !resourceControls || resourceControls.busy || result === 'pending') return;
    result = 'pending';
    try { result = await window.api.lssSheetCommand(card.id, live.id, command); }
    catch { result = 'unknown'; }
  }
  const canAdjust = $derived(commands.damage || commands.heal || (cold && live?.current != null && live.max != null));
  const hasControls = $derived(canAdjust || commands.temp || commands.add || commands.remove || commands.exhaustion || commands.charge);
  const fallback = $derived.by(() => {
    if (card.roomPaused) return t('dnd.room.paused');
    if (!$room) return t('dnd.room.connecting');
    if ($room.status === 'idle') return t('dnd.access.offline');
    if ($room.status !== 'live') return t(`dnd.room.${$room.status}`);
    if (!member) return t('dnd.access.absent');
    return t(member.freshness === 'missing' ? 'dnd.room.missing' : 'dnd.room.stale');
  });
</script>

<section class="source" class:connected={!!live}>
  {#if live}
    <div class="status">
      <strong>LSS · {live.name}</strong>
      <span>{access.busy ? t('dnd.room.pending') : allowed.length ? t('dnd.access.write') : t(cold ? 'dnd.smart.onDemand' : 'dnd.room.reading')}</span>
    </div>
    <details>
      <summary>{t('dnd.access.title')}{changes.length ? ' · ' + t('dnd.access.changes', { n: changes.length }) : ''}</summary>
      <p>{allowed.length ? t('dnd.access.allowed', { list: allowed.join(', ') }) : t(cold ? 'dnd.smart.check' : access.writable ? 'dnd.access.noActions' : 'dnd.access.enable')}</p>
      <p>{t('dnd.access.copyHint')}</p>
      {#if changes.length}
        <table>
          <thead><tr><th>{t('dnd.access.field')}</th><th>{t('dnd.access.copy')}</th><th>LSS</th></tr></thead>
          <tbody>
            {#each changes as row (row.key)}
              <tr><td>{labels[row.key]}</td><td>{row.local}</td><td>{row.remote}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </details>
  {:else}
    <div class="status"><strong>{t('dnd.access.copy')}</strong><span>{fallback}</span></div>
    <small>{t(access.waiting ? 'dnd.access.wait' : 'dnd.access.local')}</small>
  {/if}
  {#if $room && !card.roomPaused && linkedId(card) && $room.status !== 'idle'}
    {#key linkedId(card)}<RoomDiagnostics view={$room} id={linkedId(card)!} />{/key}
  {/if}
</section>
{#snippet actions()}
  {#if live && resourceControls}
    <div class="destination">{t(cold ? 'dnd.smart.check' : 'dnd.access.direct')}</div>
    <RoomActions member={{ ...live, damage: canAdjust && (cold || live.damage), heal: canAdjust && (cold || live.heal), details: live.details && { ...live.details, resources: [] } }}
      busy={resourceControls.busy || result === 'pending'} status={result} {send} />
  {/if}
{/snippet}
{#if card.roomPaused || ($room && !usesRoomConditions($room, linkedId(card)))}
  <GmConditions system={card.system} />
{/if}
<CharacterSheet adventure={$room?.adventure} inspirationMember={live} {resourceControls} card={shown} localStats={card.stats} {live}
  gmActions={hasControls ? actions : undefined}
  waiting={access.waiting} gmHp={canAdjust} />

<style>
  .source { margin: 10px 0; padding: 9px 12px; border: 1px solid var(--border); border-radius: var(--radius-m); font-size: 13px; background: var(--bg-secondary); }
  .status { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
  .status span, small, p { color: var(--text-muted); }
  .connected strong, .destination { color: var(--accent); }
  .destination { margin-top: 8px; font-size: 12px; }
  summary { cursor: pointer; margin-top: 5px; font-size: 12px; }
  p { line-height: 1.45; margin: 6px 0; }
  table { width: 100%; font-variant-numeric: tabular-nums; border-collapse: collapse; }
  th, td { padding: 4px; text-align: right; border-top: 1px solid var(--border); }
  th:first-child, td:first-child { text-align: left; }
  td:last-child { color: var(--accent); font-weight: 600; }
</style>
