<script lang="ts">
  import { Check, X } from '@lucide/svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { dispatch } from '../../renderer/lib/store.svelte';
  import type { Combatant } from '../../modules/initiative/types';

  let { c, linked }: { c: Combatant; linked: boolean } = $props();
  const tracks = ['success', 'failure'] as const;
  const saves = $derived(c.deathSaves ?? { success: 0, failure: 0 });
  const source = $derived(c.deathSaves?.lss);
  const local = $derived(!source || source.success !== saves.success || source.failure !== saves.failure);
  const hint = $derived(t('dnd.death.hint') + (linked ? ' ' + t('dnd.death.local') : ''));
</script>

<div class="saves" role="group" aria-label={c.name + ' · ' + t('pap.deathSaves')} title={hint}>
  {#if c.deathSaves?.excess}
    <div class="excess" title={t('dnd.death.excessHint')}>{t('dnd.death.excess')} <b>−{c.deathSaves.excess}</b></div>
  {/if}
  <small>{t('pap.deathSaves')}</small>
  {#each tracks as track}
    {@const count = saves[track]}
    {@const terminal = saves[track === 'success' ? 'failure' : 'success'] === 3}
    <div class="track" class:failure={track === 'failure'}>
      {#if track === 'success'}<Check size={15} />{:else}<X size={15} />{/if}
      {#each [1, 2, 3] as mark}
        <button type="button" aria-pressed={mark <= count} disabled={terminal && mark > count}
          aria-label={c.name + ' · ' + t(`dnd.death.${track}`) + ' · ' + mark}
          onclick={() => dispatch('initiative', 'markDeathSave', { id: c.id, track, mark })}>
          <span></span>
        </button>
      {/each}
    </div>
  {/each}
  {#if saves.success === 3 || saves.failure === 3}
    <strong role="status" class:failure={saves.failure === 3}>{t(c.deathSaves?.massive ? 'dnd.death.instant' : saves.failure === 3 ? 'dnd.death.dead' : 'dnd.death.stable')}</strong>
  {/if}
  {#if linked}<small>{local ? t('dnd.room.sgOnly') : 'LSS'}</small>{/if}
</div>

<style>
  .saves { width: 110px; margin: 5px auto 0; white-space: normal; text-align: center; color: var(--accent); }
  small { display: block; color: var(--text-muted); font-size: 11px; line-height: 1.25; }
  .track { display: flex; align-items: center; justify-content: center; }
  .excess { font-size: 12px; margin-bottom: 4px; }
  .excess b { font-size: 15px; }
  .excess, .failure { color: var(--danger); }
  button { display: grid; place-items: center; width: 26px; height: 24px; padding: 0; background: none; border: 0; color: inherit; cursor: pointer; }
  button:disabled { opacity: .35; cursor: default; }
  span { border: 1.5px solid currentColor; border-radius: 50%; width: 13px; height: 13px; }
  button[aria-pressed=true] span { background: currentColor; }
  button:enabled:hover span { outline: 1px solid currentColor; outline-offset: 2px; }
</style>
