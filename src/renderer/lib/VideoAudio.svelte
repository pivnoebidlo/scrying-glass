<!-- Only the control window plays sound. Displays and previews are always muted. -->
<script lang="ts">
  import type { AppState } from '../../shared/types';
  import { vaultUrl, isVideo } from '../../shared/vault';
  import { output, route } from '../../modules/music/ui/output.svelte';
  import { playback } from './playback';
  let { ms }: { ms: AppState['maps'] | AppState['scene'] } = $props();
  const path = $derived('current' in ms ? ms.current : ms.background);
  let audio = $state<HTMLAudioElement>();
  $effect(() => {
    if (!audio) return;
    audio.volume = ms.video?.volume ?? 0;
    route(audio, output.sink);
  });
</script>

{#key path}
  {#if path && isVideo(path) && ms.video?.volume}
    <audio bind:this={audio} src={vaultUrl(path)} loop use:playback={ms.video}></audio>
  {/if}
{/key}
