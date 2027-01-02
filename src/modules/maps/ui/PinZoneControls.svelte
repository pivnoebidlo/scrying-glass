<script lang="ts">
  import { Circle, RectangleHorizontal, Square } from '@lucide/svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { zoneSize, type PinZone } from '../pinZone';

  let { zone, change }: { zone: PinZone; change: (patch: Partial<PinZone>) => void } = $props();
  const shapes = [
    { id: 'circle', icon: Circle, key: 'maps.tactics.circle' },
    { id: 'square', icon: Square, key: 'maps.zone.square' },
    { id: 'rectangle', icon: RectangleHorizontal, key: 'maps.zone.rectangle' },
  ] as const;
  const shape = $derived(zone.shape ?? 'circle');
  const size = $derived(zoneSize(zone));

  function select(next: NonNullable<PinZone['shape']>) {
    const { width, height } = zoneSize({ ...zone, shape: next });
    change({ shape: next, ...(next !== 'circle' && { width }), ...(next === 'rectangle' && { height }) });
  }
</script>

<div class="shapes" role="group" aria-label={t('maps.zone.shape')}>
  <span>{t('maps.zone.shape')}</span>
  {#each shapes as option}
    <button class="icon-btn" class:active={shape === option.id} aria-pressed={shape === option.id}
      title={t(option.key)} aria-label={t(option.key)} onclick={() => select(option.id)}>
      <option.icon size={16} />
    </button>
  {/each}
</div>

{#snippet dimension(key: 'radius' | 'width' | 'height', title: string, value: number)}
  {@const max = key === 'radius' ? 30 : 60}
  <div class="dimension">
    <span>{title}</span>
    <input type="range" min="1" {max} {value} aria-label={title} oninput={e => change({ [key]: e.currentTarget.valueAsNumber })} />
    <input type="number" min="1" {max} step="1" {value} aria-label={title}
      onkeydown={e => e.key === 'Enter' && e.currentTarget.blur()}
      onchange={e => {
        const input = e.currentTarget;
        const n = Math.round(input.valueAsNumber);
        const next = Number.isFinite(n) ? Math.min(max, Math.max(1, n)) : value;
        input.value = String(next);
        if (next !== value) change({ [key]: next });
      }} />
  </div>
{/snippet}
{#if shape === 'circle'}
  {@render dimension('radius', t('maps.soundRadius'), zone.radius)}
{:else}
  {@render dimension('width', t(shape === 'square' ? 'maps.zone.side' : 'maps.zone.width'), size.width)}
  {#if shape === 'rectangle'}
    {@render dimension('height', t('maps.zone.height'), size.height)}
  {/if}
{/if}

<style>
  .shapes, .dimension { display: flex; align-items: center; gap: 6px; }
  .shapes span { flex: 1; }
  .shapes button { width: 32px; height: 27px; }
  .shapes button.active { background: var(--accent); color: white; }
  input[type="range"] { flex: 1; min-width: 0; }
  input[type="number"] { width: 48px; min-width: 0; padding: 3px; text-align: center; font-variant-numeric: tabular-nums; }
</style>
