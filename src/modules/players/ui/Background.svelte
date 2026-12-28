<!-- Always there: the status of the sheets and the window with a QR code. -->
<script lang="ts">
  import { healthAction } from '../../../shared/health';
  import { healthOf } from '../../initiative/health';
  import { onMount } from 'svelte';
  import type { ModuleProps } from '../../../renderer/lib/contrib';
  import { rolls } from '../../../renderer/lib/rolls.svelte';
  import { sheetUsage } from '../../../renderer/lib/sheetusage.svelte';
  import { dispatch, store } from '../../../renderer/lib/store.svelte';
  import { sheetResources } from '../../../systems/packs';
  import QrDialog from './QrDialog.svelte';
  import { connectPlayers, players } from './players.svelte';

  let {}: ModuleProps<'players'> = $props();

  onMount(() => {
    void connectPlayers();
    window.api.onPlayerRoll((who, r) => rolls.fromPhone(who, r.what, { total: r.total, ...(r.detail ? { detail: r.detail } : {}), ...(r.tone ? { tone: r.tone } : {}) }));
    sheetUsage.host = {
      health(ref, max) {
        if (!ref) return;
        const hp = healthOf(store.state.initiative, ref, max);
        if (!hp) return;
        return { ...hp, rest: request => window.api.restSheets([{ ref: { ...ref }, request }]), async change(action) {
          if (!healthAction(action)) return false;
          const state = await dispatch('initiative', 'changeHealth', { ref: { ...ref }, action });
          const next = healthOf(state.initiative, ref, max);
          return !!next && (action.type !== 'setTempHp' || next.temp === action.amount);
        } };
      },
      used: (card) => store.state.players.used[card.id] ?? {},
      set: (card, key, used) => void dispatch('players', 'setUsed', { card: card.id, key, used }),
      count: (card, key, limit, by) => void dispatch('players', 'count', { card: card.id, key, limit, by }),
      reset: (card, id) => void dispatch('players', 'reset', { card: card.id, keys: sheetResources(card).resets[id] ?? [] }),
    };
  });
</script>

{#if players.qr}
  <QrDialog />
{/if}
