<script lang="ts">
  import type { PhoneControls, PhoneSheet } from '../../shared/players';
  import type { CombatCommand, HealthResult } from '../../shared/lssRoom';
  import RoomActions from './RoomActions.svelte';

  let { name, details, current, max, temp, controls, submit }: {
    name: string;
    details: PhoneSheet['details'];
    current?: number;
    max: number;
    temp?: number;
    controls: PhoneControls;
    submit: (nonce: string, command: CombatCommand) => Promise<HealthResult>;
  } = $props();

  let status = $state<HealthResult | 'pending'>();
  const busy = $derived(controls.busy || status === 'pending');
  const member = $derived({
    name, current, max, temp, actions: controls.actions, damage: controls.damage, heal: controls.heal,
    details: {
      ...details,
      resources: [],
    },
  });
  async function send(command: CombatCommand) {
    if (busy) return;
    status = 'pending';
    try { status = await submit(controls.nonce, command); }
    catch { status = 'unknown'; }
  }
</script>

<RoomActions {member} {busy} status={busy ? 'pending' : status} {send} />
