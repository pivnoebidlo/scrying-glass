<script lang="ts">
  import type { WeatherEffect } from '../weather';
  import { paintWeather } from '../weatherRender';

  let { image, effects, mask, base = $bindable() }: {
    image: HTMLImageElement | HTMLVideoElement;
    effects: WeatherEffect[];
    mask?: HTMLCanvasElement;
    base?: HTMLImageElement;
  } = $props();

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;

  // Use the already decoded image. drawMap reveals it under the weather
  // only after drawing the fog, and keeps it aligned on every pan/zoom.
  $effect(() => {
    // Video already lives in MapVideo. Never move or recreate its decoder here.
    const el = image;
    if (!(el instanceof HTMLImageElement)) return;
    el.style.visibility = 'hidden';
    host.prepend(el);
    base = el;
    return () => {
      el.remove();
      base = undefined;
    };
  });

  $effect(() => {
    const ctx = canvas.getContext('2d')!;
    const size = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1920 / Math.max(1, host.clientWidth, host.clientHeight));
      canvas.width = Math.max(1, Math.round(host.clientWidth * ratio));
      canvas.height = Math.max(1, Math.round(host.clientHeight * ratio));
    };
    const observer = new ResizeObserver(size);
    observer.observe(host);
    size();
    let frame = 0, last = -Infinity;
    function tick(now: number) {
      if (now - last >= 32 && canvas.width > 1 && canvas.height > 1) {
        last = now;
        const bounds = mask || effects.some(e => e.kind === 'vortex') ? {
          map: image.getBoundingClientRect(), viewport: canvas.getBoundingClientRect(),
        } : undefined;
        paintWeather(ctx, effects, Date.now() / 1000, bounds);
        if (mask && bounds && bounds.viewport.width && bounds.viewport.height) {
          const { map, viewport } = bounds;
          const sx = canvas.width / viewport.width, sy = canvas.height / viewport.height;
          ctx.save();
          ctx.globalCompositeOperation = 'destination-out';
          ctx.drawImage(mask, (map.left - viewport.left) * sx, (map.top - viewport.top) * sy,
            map.width * sx, map.height * sy);
          ctx.restore();
        }
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  });
</script>

<div bind:this={host}><canvas bind:this={canvas}></canvas></div>

<style>
  div, canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  div { overflow: hidden; }
  div :global(img) { position: absolute; max-width: none; }
</style>
