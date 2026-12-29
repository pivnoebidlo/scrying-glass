<script lang="ts">
  import { Star } from '@lucide/svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import type { CardRef } from '../../shared/cards';
  import type { RoomMember } from '../../shared/lssRoom';
  import type { Combatant } from '../../modules/initiative/types';
  import type { Dnd5eCharacter } from './character';

  let { c, stats, ref, member, adventure, name, sheet = false }: {
    adventure?: string | null; c?: Combatant; stats?: Dnd5eCharacter; ref?: CardRef | null; member?: RoomMember; name: string; sheet?: boolean;
  } = $props();
  const active = $derived(!!(member?.details?.inspiration ?? stats?.inspiration ?? c?.inspired));
  const label = $derived(t(active ? 'dnd.insp.spend' : 'dnd.insp.grant') + ' · ' + name);
  const hint = $derived(t(active ? 'dnd.insp.spend' : 'dnd.insp.grant') + (member ? ' · ' + t(sheet ? 'dnd.insp.local' : 'dnd.room.sgOnly') : ''));
  let busy = $state(false);
  let failed = $state(false);

  async function toggle() {
    if (busy) return;
    busy = true;
    failed = false;
    try {
      const value = !active;
      if (member && member.details?.inspiration != null) {
        if (!adventure) { failed = true; return; }
        const source = member.localInspiration ? !active : active;
        const id = member.id;
        const result = await window.api.dispatch('initiative', 'setInspiration', { adventure, member: id, source, value });
        failed = (result.initiative.inspiration?.find(e => e.member === id && e.adventure === adventure)?.value ?? source) !== value;
      } else if (ref && stats) {
        const next = { ...stats };
        if (value) next.inspiration = true;
        else delete next.inspiration;
        failed = !(await window.api.updateSheetStats({ ...ref }, stats, next));
      } else if (c) {
        await window.api.dispatch('initiative', 'update', { id: c.id, changes: { inspired: value } });
      }
    } catch { failed = true; }
    finally { busy = false; }
  }
</script>

<button class:combat-icon={!sheet} class:sheet class:active aria-pressed={active} aria-label={label}
  title={sheet ? hint : undefined} data-tip={sheet ? undefined : hint}
  disabled={busy || (member && member.details?.inspiration == null && !stats)} onclick={toggle}>
  <Star size={sheet ? 20 : 17} fill={active ? 'currentColor' : 'none'} />
  {#if sheet}<span>{t('dnd.inspiration')}</span>{/if}
  {#if sheet && member}<small>{member.localInspiration || member.details?.inspiration == null ? t('dnd.room.sgOnly') : t('dnd.access.inspiration')}</small>{/if}
</button>
{#if failed}<small role="alert">{t('dnd.sh.failed')}</small>{/if}

<style>
  .sheet { display: inline-flex; align-items: center; justify-content: center; gap: 4px; background: var(--bg-primary); border: 1px solid var(--border); min-height: 26px; cursor: pointer; color: var(--text-muted); flex-direction: column; border-radius: var(--radius-m); padding: 6px 10px; font-size: 11px; }
  .sheet:enabled:hover, .sheet.active { background: var(--accent-soft); color: var(--accent); border-color: var(--accent); }
  .sheet:disabled { opacity: .55; cursor: default; }
  small { font-size: 10px; white-space: normal; }
  [role="alert"] { color: var(--danger); }
</style>
