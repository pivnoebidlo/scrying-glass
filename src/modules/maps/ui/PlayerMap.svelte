<!-- Одна карта на экране игроков: туман непрозрачный, при смене обзора вид плавно переезжает. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import WeatherLayer from './WeatherLayer.svelte';
  import { weatherLayers, weatherOf } from '../weather';
  import MapVideo from './MapVideo.svelte';
  import { vaultUrl, isVideo } from '../../../shared/vault';
  import { effectMaskCanvas, buildFog, coverPicture, shownCovers, drawMap, drawPins, fitCanvas, fitView, fogCanvas, loadImage, type LoadedImage } from '../render';
  import { drawTokens, tokenCell, type TokenView } from '../tokens';
  import type { MapData, MapView } from '../types';

  let { path, clock, data, tokens = [], pinSize = 1 }: { path: string; clock?: import('../../../shared/video').Playback; data: MapData; tokens?: TokenView[]; pinSize?: number } = $props();

  let canvas: HTMLCanvasElement;
  let weatherBase = $state<HTMLImageElement>();
  const effects = $derived(weatherLayers(weatherOf(data.weather)));
  let img = $state.raw<LoadedImage | null>(null);
  const mask = $derived(img && data.effectMask?.length ? effectMaskCanvas(img, data.effectMask) : undefined);
  let fog: HTMLCanvasElement | null = null;
  // Обзор, который сейчас на экране (во время перехода — промежуточный).
  let shown: MapView | null = null;
  let anim = 0;
  let finish: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (isVideo(path)) return;
    const src = vaultUrl(path);
    let cancelled = false;
    loadImage(src).then((i) => !cancelled && (img = i), () => {});
    return () => (cancelled = true);
  });

  function draw() {
    if (!img || !fog || !shown || !canvas) return;
    fitCanvas(canvas);
    const ctx = canvas.getContext('2d')!;
    const xf = fitView(shown, img, canvas.width, canvas.height);
    drawMap(ctx, img, fog, xf, {
      weatherBase,
      fogAlpha: 1,
      fogBlur: Math.max(canvas.width, canvas.height) * 0.006,
      grid: data.grid,
      // Roofs not lifted: the players do not see inside.
      covers: shownCovers(data.covers).flatMap((cv) => {
        const pic = coverPicture(vaultUrl(cv.image), draw);
        return pic ? [{ img: pic, area: cv.area, alpha: 1 }] : [];
      }),
      // Жетоны под туманом: в неоткрытой части их не видно.
      underFog: (c) => img && drawTokens(c, tokens, img, xf, { cell: tokenCell(data, img.w), onload: draw }),
    });
    // Метки, которые мастер показал, — поверх тумана: место игрокам уже известно.
    const r = Math.min(canvas.width, canvas.height) * 0.016 * pinSize;
    drawPins(ctx, data.pins.filter((p) => p.shown), img, xf, { r, font: `${r * 1.5}px Georgia, serif` });
  }

  // Туман перестраивается, когда меняются его операции.
  $effect(() => {
    const f = data.fog;
    const i = img;
    if (!i) return;
    untrack(() => {
      fog ??= fogCanvas(i.w, i.h);
      buildFog(f, fog);
      draw();
    });
  });

  // Сетка и метки перерисовываются сразу.
  $effect(() => {
    void weatherBase;
    void data.grid;
    void data.covers;
    void data.pins;
    void tokens;
    void data.tokenScale;
    void pinSize;
    untrack(draw);
  });

  // Обзор: первый раз — сразу, дальше — плавный переход за 0,6 с.
  $effect(() => {
    const target = data.view;
    if (!img) return;
    untrack(() => {
      cancelAnimationFrame(anim);
      clearTimeout(finish);
      const from = shown;
      // Окно не видно (например, перекрыто): анимировать незачем, requestAnimationFrame всё равно стоит.
      if (!from || document.visibilityState === 'hidden') {
        shown = target;
        draw();
        return;
      }
      const t0 = performance.now();
      const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
      const step = () => {
        const k = ease(Math.min(1, (performance.now() - t0) / 600));
        shown = {
          x: from.x + (target.x - from.x) * k,
          y: from.y + (target.y - from.y) * k,
          w: from.w + (target.w - from.w) * k,
          h: from.h + (target.h - from.h) * k,
        };
        draw();
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
      // Страховка: если кадры анимации не приходят, вид всё равно встанет на место.
      finish = setTimeout(() => {
        cancelAnimationFrame(anim);
        shown = target;
        draw();
      }, 700);
    });
  });

  $effect(() => {
    const ro = new ResizeObserver(() => draw());
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(anim);
      clearTimeout(finish);
    };
  });
</script>

{#if isVideo(path)}
  <MapVideo {path} {clock} ready={i => (img = i)} />
{/if}
{#if img && effects.some(e => e.strength > 0)}
  <WeatherLayer image={img.el} {effects} {mask} bind:base={weatherBase} />
{/if}
<canvas bind:this={canvas}></canvas>

<style>
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
</style>
