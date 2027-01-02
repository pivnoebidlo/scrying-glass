<!-- Одна карта на экране игроков: туман непрозрачный, при смене обзора вид плавно переезжает. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Exploration } from '../exploration';
  import { visionPlan } from '../vision';
  import { darkness, field, tokenMotion } from '../tactics';
  import { drawTactics } from '../tacticalRender';
  import WeatherLayer from './WeatherLayer.svelte';
  import { weatherLayers, weatherOf } from '../weather';
  import MapVideo from './MapVideo.svelte';
  import { vaultUrl, isVideo } from '../../../shared/vault';
  import { effectMaskCanvas, buildFog, coverPicture, shownCovers, drawMap, drawPins, fitCanvas, fitView, fogCanvas, loadImage, type LoadedImage } from '../render';
  import { drawTokens, tokenCell, type TokenView } from '../tokens';
  import type { MapData, MapView } from '../types';

  let { root, path, clock, data, tokens = [], pinSize = 1 }: { root: string | null; path: string; clock?: import('../../../shared/video').Playback; data: MapData; tokens?: TokenView[]; pinSize?: number } = $props();

  // The keyed layer keeps its old canvas alive during the outgoing fade.
  // Late resize and image callbacks must not draw the new map's state onto it.
  const initialPath = untrack(() => path);
  let canvas: HTMLCanvasElement;
  let weatherBase = $state<HTMLImageElement>();
  const zones = $derived(data?.tactics?.features?.filter(field) ?? []);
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

  const visibility = $derived(img && data.tactics?.vision
    ? visionPlan(data.tactics, tokens, img, data.grid.cells) : null);

  // Visibility follows committed positions. A hidden start or destination must
  // never create a visible path through a revealed stretch of the map.
  function visible(t: TokenView) {
    if (!img || !fog) return false;
    if (data.fog.ops.length || data.fog.base === 'hidden') {
      const x = Math.min(fog.width - 1, Math.floor(t.x * fog.width));
      const y = Math.min(fog.height - 1, Math.floor(t.y * fog.height));
      if (fog.getContext('2d')!.getImageData(x, y, 1, 1).data[3]) return false;
    }
    return !visibility || t.side === 'party' || visibility.visible(t);
  }

  const memoryId = $derived(data.tactics?.vision && data.tactics.remember ? data.tactics.memoryId : undefined);
  const surroundings = $derived(JSON.stringify([data.fog, data.covers, data.tactics?.features?.filter(darkness)]));
  let memory: Exploration | undefined;
  $effect(() => {
    const id = memoryId;
    if (!img || !id) return;
    memory = new Exploration(JSON.stringify([root, path, img.w, img.h]), id, img, draw);
    untrack(draw);
    return () => {
      memory?.dispose();
      memory = undefined;
    };
  });

  let moving: TokenView[] = [];
  let destination: TokenView[] = [];
  let end = 0;
  $effect(() => {
    const target = tokens.filter(t => !t.hidden);
    const now = performance.now();
    const changed = target.some((t, i) => {
      const prev = destination[i];
      return !prev || t.id !== prev.id || t.x !== prev.x || t.y !== prev.y;
    });
    if (changed) end = now + 320;
    destination = target;
    const motion = data.tactics?.instant || document.hidden || now >= end ? null
      : tokenMotion(moving, target, data.tactics?.features, visible);
    if (!motion) {
      moving = target;
      untrack(draw);
      return;
    }
    const duration = end - now;
    let frame = requestAnimationFrame(step);
    function step(time: number) {
      const k = Math.max(0, Math.min(1, (time - now) / duration));
      moving = k === 1 ? target : motion!(k);
      draw();
      if (k < 1) frame = requestAnimationFrame(step);
    }
    return () => cancelAnimationFrame(frame);
  });

  function draw() {
    if (path !== initialPath || !img || !fog || !shown || !canvas) return;
    fitCanvas(canvas);
    const ctx = canvas.getContext('2d')!;
    const xf = fitView(shown, img, canvas.width, canvas.height);
    const i = img;
    const mask = fog;
    const roofs = shownCovers(data.covers);
    const covers = roofs.flatMap(cv => {
      const pic = coverPicture(vaultUrl(cv.image), draw);
      return pic ? [{ img: pic, area: cv.area, alpha: 1 }] : [];
    });
    drawMap(ctx, img, fog, xf, {
      weatherBase,
      fogAlpha: 1,
      fogBlur: Math.max(canvas.width, canvas.height) * 0.006,
      grid: data.grid,
      // Roofs not lifted: the players do not see inside.
      covers,
      // Жетоны под туманом: в неоткрытой части их не видно.
      underFog: (c) => drawTactics(c, i, xf, data.grid.cells, data.tactics, moving,
        shownTokens => drawTokens(c, shownTokens, i, xf, { cell: tokenCell(data, i.w), onload: draw }),
        memory && memoryId ? (target, fill, key) => memory?.paint(target, xf, fill, key, surroundings,
          mask, covers.length === roofs.length ? covers : undefined, zones) : undefined),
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
    void data.tactics;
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
      if (!from || (from.x === target.x && from.y === target.y && from.w === target.w && from.h === target.h) || document.visibilityState === 'hidden') {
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
{#if img && (zones.length || effects.some(e => e.strength > 0))}
  <WeatherLayer image={img.el} {effects} {mask} features={zones} bind:base={weatherBase} />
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
