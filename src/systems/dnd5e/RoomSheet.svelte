<script lang="ts">
  import type { Card } from '../../shared/cards';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { linkedId, usesRoomConditions } from '../../shared/lssRoom';
  import { room } from './roomStore';
  import { roomStats } from './lssRoom';
  import type { Dnd5eCharacter } from './character';
  import type { ResourceControls } from './features';
  import RoomActions from './RoomActions.svelte';
  import type { CombatCommand, HealthResult } from '../../shared/lssRoom';
  import GmConditions from '../../renderer/lib/GmConditions.svelte';
  import CharacterSheet from './CharacterSheet.svelte';

  let { card }: { card: Card<Dnd5eCharacter> } = $props();
  const member = $derived($room?.members.find(m => m.id === linkedId(card)));
  const live = $derived(!card.roomPaused && member?.freshness === 'current' ? member : undefined);
  const shown = $derived(live ? { ...card, stats: roomStats(live, card.stats) } : card);
  const resourceControls = $derived.by((): ResourceControls | undefined => {
    const source = live;
    if (!source || !$room?.write || $room.status !== 'live') return;
    return {
      busy: !!$room.pending?.includes(source.id),
      actions: source.actions ?? [],
      ids: source.details?.resources.map(r => r.id) ?? [],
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
  const canAdjust = $derived(!!(resourceControls && live?.current != null && live.max != null && (live.damage || live.heal)));
</script>

{#if $room?.status && $room.status !== 'idle'}
  <div class="status" class:connected={!!live}>
    <strong>LSS · {card.roomPaused ? t('dnd.room.paused') : live ? member?.name : member?.freshness === 'stale' ? t('dnd.room.stale') : t('dnd.room.local')}</strong>
    {#if live}
      <span>{t('dnd.room.localStats')}</span>
    {/if}
  </div>
{/if}
{#snippet actions()}
  {#if live && resourceControls}
    <RoomActions member={{ ...live, damage: canAdjust && live.damage, heal: canAdjust && live.heal, details: live.details && { ...live.details, resources: [] } }}
      busy={resourceControls.busy || result === 'pending'} status={result} {send} />
  {/if}
{/snippet}
{#if card.roomPaused || ($room && !usesRoomConditions($room, linkedId(card)))}
  <GmConditions system={card.system} />
{/if}
<CharacterSheet adventure={$room?.adventure} inspirationMember={live} {resourceControls} card={shown} localStats={card.stats} {live}
  gmActions={canAdjust || resourceControls?.actions.some(a => !a.startsWith('resource.')) ? actions : undefined}
  waiting={!card.roomPaused && $room?.status !== 'idle' && ($room?.status !== 'live' || member?.freshness === 'stale')} gmHp={canAdjust} />

<style>
  .status { display: flex; flex-wrap: wrap; gap: 6px 12px; margin: 8px 0; font-size: 12px; }
  .connected strong { color: var(--accent); }
</style>
