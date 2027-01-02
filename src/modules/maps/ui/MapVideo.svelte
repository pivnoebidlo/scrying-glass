<script lang="ts">
  import { vaultUrl } from '../../../shared/vault';
  import { playback } from '../../../renderer/lib/playback';
  import type { Playback } from '../../../shared/video';
  import type { LoadedImage } from '../render';

  let { path, clock, ready, failed }: {
    path: string;
    clock?: Playback;
    ready: (image: LoadedImage) => void;
    failed?: () => void;
  } = $props();

  function loaded(el: HTMLVideoElement) {
    if (el.videoWidth && el.videoHeight) ready({ el, w: el.videoWidth, h: el.videoHeight });
    else failed?.();
  }
</script>

<!-- drawMap positions this layer and reveals it only once the fog mask is in place. -->
<video crossorigin="anonymous" src={vaultUrl(path)} playsinline loop muted preload="auto" use:playback={clock}
  onloadeddata={e => loaded(e.currentTarget)} onerror={failed}></video>

<style>
  video { position: absolute; visibility: hidden; pointer-events: none; max-width: none; }
</style>
