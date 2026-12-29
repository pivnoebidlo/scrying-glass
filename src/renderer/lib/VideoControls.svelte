<script lang="ts">
  import { Pause, Play, RotateCcw, Volume2, VolumeX } from '@lucide/svelte';
  import { dispatch } from './store.svelte';
  import { t } from './i18n.svelte';
  import type { Playback, VideoCommand } from '../../shared/video';

  let { module, playback }: { module: 'maps' | 'scene'; playback: Playback } = $props();
  const send = (command: VideoCommand) => dispatch(module, 'video', command);
  const paused = $derived(playback.started === null);
</script>

<div class="controls">
  <button class="icon-btn" title={t(paused ? 'video.play' : 'video.pause')} onclick={() => send(paused ? 'play' : 'pause')}>
    {#if paused}<Play size={15} />{:else}<Pause size={15} />{/if}
  </button>
  <button class="icon-btn" title={t('video.restart')} onclick={() => send('restart')}><RotateCcw size={15} /></button>
  <button class="icon-btn" title={t(playback.volume ? 'video.mute' : 'video.unmute')} onclick={() => send({ volume: playback.volume ? 0 : 0.5 })}>
    {#if playback.volume}<Volume2 size={15} />{:else}<VolumeX size={15} />{/if}
  </button>
  <input type="range" min="0" max="1" step="0.05" aria-label={t('video.volume')} value={playback.volume} oninput={e => send({ volume: e.currentTarget.valueAsNumber })} />
</div>

<style>
  .controls { display: flex; gap: 4px; align-items: center; }
  input { flex: 1; min-width: 0; accent-color: var(--accent); }
</style>
