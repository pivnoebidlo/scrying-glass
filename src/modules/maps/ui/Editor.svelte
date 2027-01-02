<!-- Вкладка «Карты»: редактор мастера. Туман полупрозрачный, рамкой — то, что видят игроки. -->
<script lang="ts">
  import { live as audio } from '../../music/ui/playback.svelte';
  import { zoneSize } from '../pinZone';
  import { enteredPin, partyIds, ready, triggerAtPoint } from '../triggers';
  import { scenesFor } from '../../scenes/types';
  import { activate } from '../../scenes/apply';
  import { builtin, loadBuiltin } from '../../sounds/ui/builtin.svelte';
  import { hint } from '../../../shared/hotkeys';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import RoleFolderNames from '../../../renderer/lib/RoleFolderNames.svelte';
  import { untrack } from 'svelte';
  import { Play, Moon, DoorOpen, Zap, Ruler, Flame, Sparkles, Plus, Wind, Leaf, RotateCcw, Orbit, Crosshair, CloudRain, CloudLightning, CloudFog, Sun, Snowflake, Brush, CircleUserRound, Cloud, Eraser, Eye, EyeOff, Grid2x2X, Grid3x3, Hand, Hexagon, House, List, MapPin, MapPinPlus, Maximize, Move, Move3d, ScanEye, Shield, SquareDashed, SquareDashedMousePointer, Swords, Trash2, Redo2, Undo2, UsersRound } from '@lucide/svelte';
  import type { ModuleProps } from '../../../renderer/lib/contrib';
  import { mapDisplay } from '../../../renderer/lib/nav';
  import Slider from '../../../renderer/lib/Slider.svelte';
  import { dispatch } from '../../../renderer/lib/store.svelte';
  import { visibilityHint, lightingFeature, lightingTools } from '../play';
  import { defaultTorch, opacity, POISON_COLOR, boxRatio, rectangleArea, fieldAt, lightingInBox, templatesInBox, templateAt, dragBox, boxCorners, moveSelection, moveField, lengthInCells, field, fields, templates, template, squareArea, hit as findFeature, distance, pixel, type Edit, type Feature, type Tactic, type Point } from '../tactics';
  import { drawTactics, selectionOutline } from '../tacticalRender';
  import WeatherLayer from './WeatherLayer.svelte';
  import { weatherLayers, weatherOf, WEATHER, MAX_PORTALS, portalKey, type WeatherEffect, type WeatherKind } from '../weather';
  import MapVideo from './MapVideo.svelte';
  import { vaultUrl, isVideo } from '../../../shared/vault';
  import { dataOf } from '../data';
  import { mapGroups, mapName } from '../library';
  import {
    applyFogOp, effectMaskCanvas, buildFog, drawMap, drawPins, fitCanvas, fogCanvas, loadImage, pinHead, visibleArea, type LoadedImage, type Xf,
    coverPicture,
    coverStep,
    shownCovers,
  } from '../render';
  import { FULL_VIEW, GRID_STYLE, type FogOp, type MapData, type MapPin as Pin, type MapToken, type MapView } from '../types';
  import { drawTokens, snap, tokenCell, tokenViews, type TokenView } from '../tokens';
  import { periodOf, shapeOf, type GridShape } from '../grid';
  import type { CardSummary } from '../../../shared/cards';
  import { cardAsset } from '../../../shared/cards';
  import { partyTokens } from './party';
  import PinPanel from './PinPanel.svelte';
  import TokenPanel from './TokenPanel.svelte';
  import { ui, type Tab, type Tool } from './ui.svelte';

  let { ms, app }: ModuleProps<'maps'> = $props();

  const groups = $derived(app.vault.tree ? mapGroups(app.vault.tree, app.vault.name, ms, app.adventures) : []);
  const known = $derived(new Set(groups.flatMap((g) => g.items)));
  // Открыта выбранная карта, иначе та, что у игроков, иначе первая.
  const path = $derived(
    ui.selected && known.has(ui.selected) ? ui.selected : (ms.current ?? groups[0]?.items[0] ?? null)
  );
  const data = $derived(path ? dataOf(ms, path) : null);
  const shown = $derived(!!path && ms.current === path);

  type ToolDef = { id: Tool; icon: typeof Hand };
  const PAN: ToolDef = { id: 'pan', icon: Hand };
  // The sections of the top row and the tools of each (the hand in all of them).
  const TABS: { id: Tab; icon: typeof Hand }[] = [
    { id: 'play', icon: Play },
    { id: 'tokens', icon: UsersRound },
    { id: 'fog', icon: Cloud },
    { id: 'lighting', icon: Moon },
    { id: 'pins', icon: MapPin },
    { id: 'tactics', icon: Ruler },
    { id: 'weather', icon: Sparkles },
    { id: 'covers', icon: House },
    { id: 'grid', icon: Grid3x3 },
    { id: 'view', icon: ScanEye },
  ];
  // Roofs: only on a map that has them (made in the map editor).
  const tabs = $derived(TABS.filter(tb => tb.id !== 'covers' || !!data?.covers?.length));
  const icons = { clear: Sun, rain: CloudRain, snow: Snowflake, mist: CloudFog, storm: CloudLightning, sandstorm: Wind, leaves: Leaf, embers: Flame, fireflies: Sparkles, vortex: Orbit };
  const weather = $derived(weatherOf(data?.weather));
  const features = $derived(data?.tactics?.features ?? []);
  const tactical = $derived(ui.tab === 'tactics');
  const zones = $derived(features.filter(field));
  const effects = $derived(weatherLayers(weather));
  const portals = $derived(effects.filter(e => e.kind === 'vortex'));
  const localEffects = $derived(ui.tab === 'weather' && ui.tool === 'drawTactic');
  const masking = $derived(ui.tab === 'weather' && ui.tool !== 'pan' && !localEffects);
  let placing = $state<string | null>(null);
  const placingVortex = $derived(placing && ui.tab === 'weather' && ui.tool === 'pan');
  $effect(() => {
    if (ui.tab !== 'weather' || ui.tool !== 'pan' || (placing && placing !== '+' && !portals.some(p => portalKey(p) === placing))) placing = null;
  });
  function place(id: string) {
    ui.tool = 'pan';
    placing = placing === id ? null : id;
  }
  function setWeather(kind: WeatherKind, changes?: Partial<WeatherEffect>, portalId?: string) {
    if (path) dispatch('maps', 'editWeather', { path, kind, changes, portalId });
  }
  function maskOp(op: FogOp | 'clear') {
    if (path) return dispatch('maps', 'maskEffects', { path, op });
  }
  const maskTools = [
    { id: 'hideRect', icon: SquareDashed }, { id: 'hide', icon: Brush },
    { id: 'revealRect', icon: SquareDashedMousePointer }, { id: 'reveal', icon: Eraser },
  ] as const;
  const TAB_TOOLS: Record<Tab, ToolDef[]> = {
    play: [],
    lighting: [{ id: 'select', icon: SquareDashedMousePointer }, PAN],
    fog: [
      PAN,
      { id: 'reveal', icon: Brush },
      { id: 'hide', icon: Eraser },
      { id: 'revealRect', icon: SquareDashedMousePointer },
      { id: 'hideRect', icon: SquareDashed },
    ],
    view: [PAN, { id: 'view', icon: Move }],
    grid: [PAN, { id: 'grid', icon: Move3d }],
    tactics: [{ id: 'select', icon: SquareDashedMousePointer }, PAN],
    tokens: [PAN, { id: 'token', icon: CircleUserRound }],
    pins: [PAN, { id: 'pin', icon: MapPinPlus }],
    weather: [PAN],
    covers: [PAN, { id: 'cover', icon: House }],
  };
  // The tool a section starts with; the fog remembers the last one.
  let fogTool: Tool = 'reveal';
  const START: Record<Exclude<Tab, 'fog'>, Tool> = { play: 'token', lighting: 'select', tactics: 'drawTactic', view: 'view', grid: 'pan', tokens: 'token', pins: 'pin', covers: 'cover', weather: 'pan' };

  function openTab(tab: Tab) {
    if (passage) cancelPassage();
    created = null;
    if (ui.tab === 'fog' && ui.tool !== 'pan') fogTool = ui.tool;
    selection = [];
    ui.tab = tab;
    ui.tool = tab === 'fog' ? fogTool : START[tab];
    if (tab === 'tokens') ui.tokenList = true;
    if (tab === 'play') {
      ui.pin = null;
      ui.follow = false;
    }
  }

  // Метки этой карты; выбранная — та, что открыта в панели.
  const pins = $derived(data?.pins ?? []);
  const pin = $derived(pins.find((p) => p.id === ui.pin) ?? null);
  // Жетоны с состоянием участников боя (ход, ранения, побеждён).
  const tokens = $derived(data ? tokenViews(data.tokens, app.initiative) : []);

  let canvas = $state<HTMLCanvasElement>();
  let failed = $state(false);
  let weatherBase = $state<HTMLImageElement>();
  let img = $state.raw<LoadedImage | null>(null);
  const mask = $derived(img && (masking || data?.effectMask?.length) ? effectMaskCanvas(img, data?.effectMask ?? []) : undefined);
  let fog: HTMLCanvasElement | null = null;
  // Вид мастера: свой, у игроков — другой (data.view).
  let xf: Xf = { s: 1, ox: 0, oy: 0 };
  let fitted = false;
  let spaceDown = $state(false);
  let pointer: { x: number; y: number } | null = null;
  let viewPreview: MapView | null = null;

  type Drag =
    | { kind: 'trigger' | 'door'; id: string; sx: number; sy: number }
    | { kind: 'pan'; sx: number; sy: number; ox: number; oy: number }
    | { kind: 'brush'; mask?: HTMLCanvasElement; op: Extract<FogOp, { kind: 'brush' }>; lx: number; ly: number }
    | { kind: 'rect'; mask?: HTMLCanvasElement; mode: 'reveal' | 'hide'; x0: number; y0: number; x1: number; y1: number }
    | { kind: 'view'; sx: number; sy: number; view0: MapView }
    | { kind: 'resize'; handle: Handle; r0: Rect }
    | { kind: 'pin'; id: string; sx: number; sy: number; x0: number; y0: number; moved: boolean }
    | { kind: 'box'; start: Point; end: Point; base: string[] }
    | { kind: 'moveSelection'; start: Point; ids: Set<string>; delta?: Point }
    | { kind: 'shiftFeature'; start: Point; original: Feature; f: Feature; corner?: Point }
    | { kind: 'tactic'; f: Feature; start: Point; box?: 'square' | 'rectangle'; invalid?: boolean }
    | { kind: 'grid'; sx: number; sy: number; ox: number; oy: number }
    | { kind: 'token'; id: string; sx: number; sy: number; x0: number; y0: number; moved: boolean };
  let drag = $state.raw<Drag | null>(null);
  let outline = $state('');
  let selection = $state.raw<string[]>([]);
  let zoneId = $state<string>();
  let overZone = $state(false);
  const selectedZone = $derived(localEffects ? zones.find(z => z.id === zoneId) : undefined);
  const shifted = $derived(drag?.kind === 'shiftFeature' ? drag.f : undefined);
  function inBox(start: Point, end: Point) {
    return tactical && img ? templatesInBox(features, toMap(start), toMap(end), img)
      : lightingInBox(features, toMap(start), toMap(end));
  }
  const highlight = $derived.by(() => {
    if (selectedZone) return new Set([selectedZone.id]);
    if (drag?.kind === 'moveSelection') return drag.ids;
    if (drag?.kind === 'box') return new Set([...drag.base, ...inBox(drag.start, drag.end)]);
    return new Set(selection);
  });
  const shownFeatures = $derived(drag?.kind === 'moveSelection' && drag.delta
    ? moveSelection(features, drag.ids, drag.delta, tactical)
    : shifted ? features.map(f => f.id === shifted?.id ? shifted! : f) : features);
  const animatedZones = $derived(shownFeatures.filter(field));
  // Метка, которую сейчас тащат: её новое место до отпускания мыши.
  let pinPreview: { id: string; x: number; y: number } | null = null;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;
  function clearListener() {
    clearTimeout(previewTimer);
    previewTimer = undefined;
    audio.listener = null;
  }
  $effect(() => clearListener);
  let tokenPreview: { id: string; x: number; y: number } | null = null;
  let hoverToken: string | null = null;
  // Сдвиг сетки, пока его тащат.
  let gridPreview: { ox: number; oy: number } | null = null;
  let overPin = $state(false);
  const PIN_R = 11;

  const dpr = () => window.devicePixelRatio || 1;

  // Zoom and pan redraw once a frame, however many events come in it.
  let frameReq = 0;
  function redraw() {
    if (frameReq) return;
    frameReq = requestAnimationFrame(() => {
      frameReq = 0;
      draw();
    });
  }

  // ---- Загрузка карты ----
  $effect(() => {
    const p = path;
    tokenPreview = null;
    clearListener();
    teleportError = false;
    triggerError = false;
    img = null;
    selection = [];
    zoneId = undefined;
    fog = null;
    drag = null;
    fitted = false;
    failed = false;
    if (!p || isVideo(p)) return;
    let cancelled = false;
    loadImage(vaultUrl(p)).then((i) => !cancelled && (img = i), () => !cancelled && (failed = true));
    return () => (cancelled = true);
  });

  $effect(() => {
    const f = data?.fog;
    const i = img;
    if (!f || !i) return;
    untrack(() => {
      fog ??= fogCanvas(i.w, i.h);
      buildFog(f, fog);
      draw();
    });
  });

  $effect(() => {
    void data?.view;
    void weatherBase;
    void mask;
    void selectedZone;
    void highlight;
    void masking;
    void ui.tab;
    void portals;
    void data?.tactics;
    void data?.grid;
    void data?.covers;
    void data?.pins;
    void choosingMap;
    void data?.tokenScale;
    void ui.tokenScale;
    void ui.pin;
    void tokens;
    void ui.token;
    void ui.tool;
    untrack(draw);
  });

  // Другая карта — метка с прошлой не выбрана.
  $effect(() => {
    void path;
    untrack(() => {
      placing = null;
      ui.pin = null;
      ui.token = null;
      ui.follow = false;
    });
  });

  // ---- Рисование ----
  function fit(c: HTMLCanvasElement, i: LoadedImage) {
    const pad = 24 * dpr();
    const s = Math.min((c.width - pad * 2) / i.w, (c.height - pad * 2) / i.h);
    xf = { s, ox: (c.width - i.w * s) / 2, oy: (c.height - i.h * s) / 2 };
  }

  function draw() {
    const c = canvas;
    if (!img || !fog || !c || !data) return;
    fitCanvas(c);
    if (!fitted) {
      fit(c, img);
      fitted = true;
    }
    const ctx = c.getContext('2d')!;
    outline = selectionOutline(shownFeatures, highlight, img, xf, dpr());
    const tv = tokenPreview;
    const i = img;
    const { grid } = data;
    const tactics = shownFeatures !== features ? { ...data.tactics, features: shownFeatures } : data.tactics;
    const liveTokens = tv ? tokens.map(t => t.id === tv.id ? { ...t, x: tv.x, y: tv.y } : t) : tokens;
    const preview = drag?.kind === 'tactic' && !drag.invalid ? drag.f : undefined;
    drawMap(ctx, img, fog, xf, {
      weatherBase,
      fogAlpha: 0.6,
      fogBlur: 0,
      grid: gridPreview ? { ...data.grid, ...gridPreview } : data.grid,
      // Roofs and storeys not lifted: in their section as the players see them; elsewhere the GM sees a little through.
      covers: shownCovers(data.covers).flatMap((cv) => {
        const pic = coverPicture(vaultUrl(cv.image), draw);
        return pic ? [{ img: pic, area: cv.area, alpha: ui.tab === 'covers' ? 1 : 0.8 }] : [];
      }),
      underFog: c => drawTactics(c, i, xf, grid.cells, tactics, liveTokens,
        shownTokens => drawTokens(c, shownTokens, i, xf, {
          cell: tokenCell(live(data), i.w),
          onload: draw,
          master: { selected: ui.token, hover: hoverToken, font: `500 ${11 * dpr()}px -apple-system, system-ui, sans-serif` },
        }), undefined, true, localEffects ? 'fields' : lighting ? 'lighting' : playing ? 'play' : undefined, preview, highlight),
    });
    if (masking && mask) {
      ctx.save();
      ctx.resetTransform();
      ctx.globalAlpha = 0.42;
      ctx.drawImage(mask, xf.ox, xf.oy, img.w * xf.s, img.h * xf.s);
      ctx.restore();
    }
    // Match the editor rows even when several portals have the same color.
    if (ui.tab === 'weather' && !masking && portals.length > 1) {
      ctx.save();
      ctx.resetTransform();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${12 * dpr()}px system-ui`;
      portals.forEach(({ center }, index) => {
        if (!center) return;
        const x = xf.ox + center.x * i.w * xf.s, y = xf.oy + center.y * i.h * xf.s;
        ctx.fillStyle = '#090819dd';
        ctx.beginPath();
        ctx.arc(x, y, 10 * dpr(), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillText(String(index + 1), x, y);
      });
      ctx.restore();
    }
    const pv = pinPreview;
    if (ui.tab === 'pins' || ui.tab === 'tokens' || playing) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.setLineDash([6 * dpr(), 4 * dpr()]);
      ctx.lineWidth = 1.5 * dpr();
      for (const pin of pins) {
        if (ui.tool === 'trigger' ? !pin.trigger : ui.tab === 'pins' && ui.pin !== pin.id) continue;
        if (playing && !ready(pin)) continue;
        const center = pv?.id === pin.id ? pv : pin;
        for (const zone of [pin.sound, pin.trigger]) {
          if ((playing || ui.tool === 'trigger') && zone === pin.sound) continue;
          if (!zone) continue;
          const { box, width, height } = zoneSize(zone);
          if (!(width > 0 && height > 0) || !Number.isFinite(width + height)) continue;
          const trigger = 'spent' in zone;
          ctx.globalAlpha = trigger && zone.spent ? 0.3 : 1;
          ctx.beginPath();
          const x = xf.ox + center.x * img.w * xf.s;
          const y = xf.oy + center.y * img.h * xf.s;
          const cell = img.w * xf.s / data.grid.cells;
          if (box) ctx.rect(x - width * cell / 2, y - height * cell / 2, width * cell, height * cell);
          else ctx.arc(x, y, width * cell / 2, 0, 2 * Math.PI);
          const portal = trigger && zone.destination;
          ctx.fillStyle = portal ? 'rgba(95,210,255,0.14)' : trigger ? 'rgba(255,85,80,0.12)' : 'rgba(255,201,97,0.07)';
          ctx.strokeStyle = portal ? '#69e1ff' : trigger ? '#ff736a' : 'rgba(255,212,125,0.85)';
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // Keep an arriving token's portrait visible while dragging it off the exit.
    const markers = ui.tab === 'tokens' || playing ? pins.filter(p => !liveTokens.some(t => t.x === p.x && t.y === p.y)) : pins;
    drawPins(ctx, pv ? markers.map((p) => (p.id === pv.id ? { ...p, x: pv.x, y: pv.y } : p)) : markers, img, xf, {
      r: PIN_R * dpr(),
      font: `600 ${12 * dpr()}px -apple-system, system-ui, sans-serif`,
      master: { selected: ui.pin },
    });

    if (choosingMap && passage?.entry) {
      drawPins(ctx, [{ ...passage.entry, id: 'draft', title: '', note: '', icon: 'door', color: 'blue', shown: false }],
        img, xf, { r: PIN_R * dpr(), font: '12px system-ui', master: { selected: 'draft' } });
    }

    // Что видят игроки: обзор, вписанный в экран с его пропорциями.
    const fr = frame()!;
    const [rx, ry, rw, rh] = [fr.x, fr.y, fr.w, fr.h];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.lineWidth = 2 * dpr();
    ctx.strokeStyle = shown ? '#8a5cf5' : 'rgba(138, 92, 245, 0.55)';
    ctx.setLineDash(shown ? [] : [8 * dpr(), 6 * dpr()]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);
    ctx.font = `${12 * dpr()}px -apple-system, system-ui, sans-serif`;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillText(shown ? t('maps.playersSee') : t('maps.playersWillSee'), rx + 6 * dpr(), ry - 6 * dpr());
    if (drag?.kind === 'box') {
      const { start, end } = drag;
      ctx.save();
      ctx.fillStyle = 'rgba(255,218,88,0.12)';
      ctx.strokeStyle = '#ffda58';
      ctx.setLineDash([6 * dpr(), 4 * dpr()]);
      ctx.fillRect(start.x, start.y, end.x - start.x, end.y - start.y);
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
      ctx.restore();
    }
    // The frame tool: handles to resize it.
    if (ui.tool === 'view') {
      const k = 4 * dpr();
      for (const [hx, hy] of Object.values(handlePoints(fr))) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(hx - k, hy - k, k * 2, k * 2);
        ctx.strokeRect(hx - k, hy - k, k * 2, k * 2);
      }
    }

    if (drag?.kind === 'rect') {
      const x = Math.min(drag.x0, drag.x1);
      const y = Math.min(drag.y0, drag.y1);
      ctx.fillStyle = drag.mode === 'reveal' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x, y, Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0));
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1 * dpr();
      ctx.strokeRect(x, y, Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0));
    }

    if (pointer && (ui.tool === 'reveal' || ui.tool === 'hide') && !spaceDown) {
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, ui.brush * dpr(), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.5 * dpr();
      ctx.stroke();
    }
    if (ui.follow) followSoon();
  }

  // ---- The players' frame ----
  type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
  type Rect = { x: number; y: number; w: number; h: number };
  // The frame players see, in canvas pixels (the view fitted to their screen's proportions).
  function frame(view?: MapView): Rect | null {
    if (!img || !data) return null;
    const d = mapDisplay();
    const v = visibleArea(view ?? viewPreview ?? data.view, img, d ? d.width / d.height : 16 / 9);
    return { x: v.x * img.w * xf.s + xf.ox, y: v.y * img.h * xf.s + xf.oy, w: v.w * img.w * xf.s, h: v.h * img.h * xf.s };
  }
  function handlePoints(r: Rect): Record<Handle, [number, number]> {
    const [l, c, rt, t, m, b] = [r.x, r.x + r.w / 2, r.x + r.w, r.y, r.y + r.h / 2, r.y + r.h];
    return { nw: [l, t], n: [c, t], ne: [rt, t], e: [rt, m], se: [rt, b], s: [c, b], sw: [l, b], w: [l, m] };
  }
  function handleAt(p: { x: number; y: number }): Handle | null {
    const r = frame();
    if (!r) return null;
    const near = 8 * dpr();
    for (const [h, [hx, hy]] of Object.entries(handlePoints(r)) as [Handle, [number, number]][]) {
      if (Math.abs(p.x - hx) <= near && Math.abs(p.y - hy) <= near) return h;
    }
    // Anywhere along an edge, not only at its middle.
    const inX = p.x > r.x && p.x < r.x + r.w;
    const inY = p.y > r.y && p.y < r.y + r.h;
    if (inX && Math.abs(p.y - r.y) <= near) return 'n';
    if (inX && Math.abs(p.y - r.y - r.h) <= near) return 's';
    if (inY && Math.abs(p.x - r.x) <= near) return 'w';
    if (inY && Math.abs(p.x - r.x - r.w) <= near) return 'e';
    return null;
  }
  // The frame resized by a handle: the opposite side (or corner) stays, the proportions stay the players' screen's;
  // an edge grows the other way about the middle.
  function resized(r0: Rect, h: Handle, p: { x: number; y: number }): Rect {
    const a = r0.w / r0.h;
    const min = 24 * dpr();
    const west = h.includes('w');
    const north = h.includes('n');
    const ax = west ? r0.x + r0.w : r0.x;
    const ay = north ? r0.y + r0.h : r0.y;
    let w: number;
    if (h === 'n' || h === 's') w = Math.abs(p.y - ay) * a;
    else if (h === 'e' || h === 'w') w = Math.abs(p.x - ax);
    else w = Math.max(Math.abs(p.x - ax), Math.abs(p.y - ay) * a);
    w = Math.max(w, min * a);
    const hh = w / a;
    const x = h === 'n' || h === 's' ? r0.x + r0.w / 2 - w / 2 : west ? ax - w : ax;
    const y = h === 'e' || h === 'w' ? r0.y + r0.h / 2 - hh / 2 : north ? ay - hh : ay;
    return { x, y, w, h: hh };
  }
  const toView = (r: Rect): MapView => ({ x: (r.x - xf.ox) / xf.s / img!.w, y: (r.y - xf.oy) / xf.s / img!.h, w: r.w / xf.s / img!.w, h: r.h / xf.s / img!.h });
  const HANDLE_CURSOR: Record<Handle, string> = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };
  let hoverHandle = $state<Handle | null>(null);

  // ---- Мышь ----
  // Точка события в пикселях canvas (от clientX: offsetX бывает неточным, например у программных событий).
  const at = (e: PointerEvent | WheelEvent) => {
    const r = canvas!.getBoundingClientRect();
    return { x: (e.clientX - r.left) * dpr(), y: (e.clientY - r.top) * dpr() };
  };
  const toMap = (p: { x: number; y: number }) => ({
    x: (p.x - xf.ox) / xf.s / img!.w,
    y: (p.y - xf.oy) / xf.s / img!.h,
  });

  // Метка под точкой canvas (сверху — последняя поставленная).
  function pinAt(p: { x: number; y: number }): Pin | null {
    if (!img) return null;
    const r = PIN_R * dpr();
    for (let i = pins.length - 1; i >= 0; i--) {
      // A token arriving on a passage obscures the marker. Never click through it.
      if (playing && tokens.some(t => t.x === pins[i]!.x && t.y === pins[i]!.y)) continue;
      const h = pinHead(pins[i]!, img, xf, r);
      const tip = h.y + r * 1.9;
      if (Math.hypot(p.x - h.x, p.y - h.y) <= r * 1.4 || (Math.abs(p.x - h.x) < r * 0.6 && p.y > h.y && p.y <= tip)) return pins[i]!;
    }
    return null;
  }

  function doorAt(p: Point) {
    return img && hasDoors ? findFeature(features, toMap(p), img, 9 * dpr() / xf.s, true) : undefined;
  }

  function triggerAt(p: { x: number; y: number }) {
    if (!img || !data) return;
    const direct = pinAt(p);
    if (direct) return ready(direct) ? direct : undefined;
    return triggerAtPoint(pins, toMap(p), data.grid.cells, img.h / img.w);
  }

  // Жетон под точкой canvas (сверху — маленькие, их рисуют последними).
  function tokenAt(p: { x: number; y: number }): TokenView | null {
    if (!img || !data) return null;
    const cell = tokenCell(live(data), img.w) * xf.s;
    let best: TokenView | null = null;
    for (const t of tokens) {
      const d = Math.hypot(p.x - (t.x * img.w * xf.s + xf.ox), p.y - (t.y * img.h * xf.s + xf.oy));
      if (d <= (t.size * cell) / 2 && (!best || t.size <= best.size)) best = t;
    }
    return best;
  }

  const modes = [...templates, 'erase'] as const;
  const playing = $derived(ui.tab === 'play');
  const lighting = $derived(ui.tab === 'lighting');
  const selectedToken = $derived(tokens.find(token => token.id === ui.token));
  const warning = $derived(data && visibilityHint(data, tokens));
  const passagePins = $derived(pins.flatMap(p => {
    const dest = p.trigger?.destination;
    if (!dest || !ready(p) || !known.has(dest.path)) return [];
    if (!ms.maps[dest.path]?.pins.some(exit => exit.id === dest.pinId)) return [];
    return [{ pin: p, name: mapName(dest.path) }];
  }));
  const hasDoors = $derived(features.some(f => f.kind === 'door'));
  function tokenSettings() {
    if (!selectedToken || selectedToken.side !== 'party') ui.token = tokens.find(token => token.side === 'party' && !token.hidden)?.id ?? null;
    openTab('tokens');
  }
  function toggleTorch(token: TokenView) {
    if (!path) return;
    const torch = token.torch ?? defaultTorch;
    dispatch('maps', 'updateToken', { path, id: token.id, changes: { torch: { ...torch, lit: !torch.lit } } });
  }

  const zoneModes = [...fields, 'erase'] as const;
  let zoneMode = $state<typeof zoneModes[number]>('poison');
  let zoneShape = $state<'circle' | 'square' | 'rectangle'>('circle');
  let side = $state(3);
  const sideCells = $derived(Math.min(Math.floor(data?.grid.cells ?? 30), Math.max(1, Math.round(side || 1))));
  let height = $state(1);
  const heightCells = $derived(zoneShape === 'rectangle'
    ? Math.min(Math.max(1, Math.floor((data?.grid.cells ?? 30) * (img ? img.h / img.w : 1))), Math.max(1, Math.round(height || 1)))
    : sideCells);
  const editable = $derived(localEffects ? zones : features.filter(lighting ? lightingFeature : template));

  function historyStep(direction: 'undo' | 'redo') {
    if (!path || passage || drag || !ms.history?.[path]?.[direction]) return;
    focusTitle = false;
    ui.pin = ui.token = null;
    selection = [];
    zoneId = undefined;
    void dispatch('maps', direction, { path });
  }

  const lamps = $derived(features.filter(f => f.kind === 'light'));
  function lampAt(p: Point) {
    if (!img || (!playing && !(lighting && (ui.tool === 'pan' || mode !== 'erase')))) return;
    return fieldAt(lamps, toMap(p), img, 14 * dpr() / xf.s, true);
  }

  function boxAt(point: Point) {
    const grid = data!.grid;
    const center = grid.on && shapeOf(grid) === 'square' ? snap(point.x, point.y, sideCells, grid, img!, heightCells) : point;
    const a = endpoint(center, 'poison');
    return zoneShape === 'rectangle' ? rectangleArea(a, sideCells, heightCells, grid.cells) : squareArea(a, sideCells, grid.cells);
  }
  let templateMode = $state<typeof modes[number]>('ruler');
  let lightingMode = $state<typeof lightingTools[number]>('wall');
  const mode = $derived(lighting ? lightingMode : templateMode);
  const selected = $derived(lighting || tactical ? editable.filter(f => selection.includes(f.id)) : []);
  const single = $derived(selected.length === 1 ? selected[0] : undefined);

  function selectedBoxIn(ids: Set<string>) {
    return editable.some(f => ids.has(f.id) && boxRatio(f));
  }

  function cornerAt(p: Point) {
    const f = selectedZone ?? single;
    if (!img || !f || !boxRatio(f) || (localEffects && zoneMode === 'erase')) return;
    const corners = boxCorners(f, img);
    const m = pixel(toMap(p), img);
    const i = corners.findIndex(q => distance(m, pixel(q, img!)) * xf.s <= 9 * dpr());
    if (i >= 0) return { f, corner: corners[3-i]!, cursor: i === 0 || i === 3 ? 'nwse-resize' : 'nesw-resize' };
  }

  let cornerCursor = $state<string>();
  function featureAt(p: Point) {
    if (img && tactical && (ui.tool !== 'drawTactic' || mode !== 'erase')) {
      return templateAt(editable, toMap(p), img, 8*dpr()/xf.s, ui.tool !== 'drawTactic');
    }

    if (!img || !lighting) return;
    const m = toMap(p), tolerance = 9 * dpr() / xf.s;
    if (ui.tool === 'drawTactic') {
      if (mode === 'door') return doorAt(p);
      if (mode !== 'wall') return;
      const wall = findFeature(editable.filter(f => f.kind === 'wall'), m, img, tolerance);
      // Start a connected wall at a joint. The selection tool can grab the ends too.
      if (wall && [wall.a, wall.b].every(q => distance(pixel(m, img!), pixel(q, img!)) > tolerance)) return wall;
      return;
    }
    return doorAt(p) ?? (ui.tool === 'select' ? fieldAt(lamps, m, img, 14 * dpr() / xf.s, true) : undefined)
      ?? findFeature(editable.filter(f => f.kind === 'wall'), m, img, tolerance);
  }

  let cloudTint = $state(POISON_COLOR);
  let lightColor = $state('#ffad42');
  function tactic(op: Edit) {
    if (path) return dispatch('maps', 'tactics', { path, op });
  }

  function endpoint(p: Point, kind: Tactic) {
    const m = { x: Math.max(0, Math.min(1, p.x)), y: Math.max(0, Math.min(1, p.y)) };
    if (!img || (kind !== 'wall' && kind !== 'door')) return m;
    let best = m, limit = 9 * dpr() / xf.s;
    for (const f of features) {
      if (f.kind !== 'wall' && f.kind !== 'door') continue;
      for (const q of [f.a, f.b]) {
        const d = distance(pixel(m, img), pixel(q, img));
        if (d < limit) { best = q; limit = d; }
      }
    }
    return { ...best };
  }

  function deleteSelection() {
    if (!selected.length || drag) return;
    tactic({ removeSelection: selected.map(f => f.id), templates: tactical });
    selection = [];
  }

  function deleteZone() {
    if (!selectedZone) return;
    if (drag?.kind === 'shiftFeature') drag = null;
    tactic({ remove: selectedZone.id });
    zoneId = undefined;
  }

  function down(e: PointerEvent) {
    if (!img || !fog || !path || !data || !canvas) return;
    // Недописанное название или заметка сохраняются до того, как выбор метки сменится.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    try {
      canvas.setPointerCapture(e.pointerId); // чтобы мазок не обрывался, если мышь ушла за край
    } catch {
      /* бывает у необычных устройств ввода; рисовать можно и без захвата */
    }
    const p = at(e);
    if (passage && !spaceDown && e.button === 0) {
      void placePassage(toMap(p));
      return;
    }
    if (!passage && tactical && !spaceDown && (e.button === 2 || (e.button === 0 && ui.tool === 'drawTactic' && mode === 'erase'))) {
      const f = templateAt(editable, toMap(p), img, 9*dpr()/xf.s, true);
      if (f) {
        selection = selection.filter(id => id !== f.id);
        tactic({ remove: f.id });
      }
      return;
    }
    if (!spaceDown && e.button === 0) {
      const handle = cornerAt(p);
      if (handle) {
        drag = { kind: 'shiftFeature', start: toMap(p), original: handle.f, f: handle.f, corner: handle.corner };
        return draw();
      }
      if (lighting || tactical) {
        const target = featureAt(p);
        if (target) {
          const ids = new Set(selection);
          if (e.shiftKey) {
            if (!ids.delete(target.id)) ids.add(target.id);
            selection = [...ids];
            return;
          }
          if (!ids.has(target.id)) {
            ids.clear();
            ids.add(target.id);
          }
          drag = { kind: 'moveSelection', start: p, ids };
          return draw();
        }
        if (ui.tool === 'select') {
          drag = { kind: 'box', start: p, end: p, base: e.shiftKey ? selection : [] };
          return draw();
        }
        if (ui.tool === 'pan') selection = [];
      }
      const lamp = lampAt(p);
      if (lamp && !(playing && (tokenAt(p) || doorAt(p) || pinAt(p)))) {
        drag = { kind: 'shiftFeature', start: toMap(p), original: lamp, f: lamp };
        return draw();
      }
    }
    if (playing && !spaceDown && e.button === 0 && !tokenAt(p)) {
      // Only a direct click acts in play mode. Dragging elsewhere pans the map.
      const pin = pinAt(p);
      const door = doorAt(p);
      if (pin && ready(pin)) drag = { kind: 'trigger', id: pin.id, sx: p.x, sy: p.y };
      else if (door) drag = { kind: 'door', id: door.id, sx: p.x, sy: p.y };
      else drag = { kind: 'pan', sx: p.x, sy: p.y, ox: xf.ox, oy: xf.oy };
      return;
    }
    if (ui.tool === 'trigger' && !spaceDown && e.button === 0) {
      const hit = triggerAt(p);
      drag = hit ? { kind: 'trigger', id: hit.id, sx: p.x, sy: p.y }
        : { kind: 'pan', sx: p.x, sy: p.y, ox: xf.ox, oy: xf.oy };
      return;
    }
    if (localEffects && !spaceDown && (e.button === 0 || e.button === 2)) {
      const m = toMap(p);
      const erase = zoneMode === 'erase' || e.button === 2;
      const zone = fieldAt(zones, m, img, 10 * dpr() / xf.s, !erase);
      zoneId = zone?.id;
      if (erase) {
        if (zone) tactic({ remove: zone.id });
        return;
      }
      if (zone) {
        drag = { kind: 'shiftFeature', start: m, original: zone, f: zone };
        return draw();
      }
    }
    if (ui.tool === 'drawTactic' && e.button === 0 && !spaceDown) {
      const m = toMap(p);
      if (m.x < 0 || m.x > 1 || m.y < 0 || m.y > 1) return;
      const kind = localEffects ? zoneMode : mode;
      if (kind === 'erase') {
        const f = findFeature(editable, m, img, 9 * dpr() / xf.s);
        if (f) tactic({ remove: f.id });
        return;
      }
      const a = endpoint(m, kind);
      const box = localEffects ? (zoneShape === 'circle' ? undefined : zoneShape)
        : kind === 'square' || kind === 'rectangle' ? kind : undefined;
      drag = { kind: 'tactic', start: m, box, f: { id: crypto.randomUUID(), kind,
        ...(localEffects && zoneShape !== 'circle' ? boxAt(m) : { a, b: a }),
        ...(kind === 'light' ? { color: lightColor } : kind === 'poison' ? { color: cloudTint } : {}) } };
      draw();
      return;
    }
    if (placingVortex && e.button === 0 && !spaceDown) {
      const center = toMap(p);
      if (center.x >= 0 && center.x <= 1 && center.y >= 0 && center.y <= 1) {
        if (placing === '+') dispatch('maps', 'addPortal', { path, id: crypto.randomUUID(), center });
        else if (placing) setWeather('vortex', { center }, placing);
        placing = null;
      }
      return;
    }
    const hit = e.button === 0 && !spaceDown && (ui.tool === 'pin' || ui.tool === 'pan') ? pinAt(p) : null;
    const tok = !hit && e.button === 0 && !spaceDown && (ui.tool === 'token' || ui.tool === 'pan') ? tokenAt(p) : null;
    if (!hit && !tok && e.button === 0 && !spaceDown && ui.tab === 'pins' && (pin || ui.pinList)) {
      ui.pin = null;
      ui.pinList = focusTitle = false;
      return;
    }
    if (tok) {
      // Changing toolbar height during a drag shifts the canvas under the pointer.
      if (!playing) {
        ui.token = tok.id;
        ui.pin = null;
        ui.tool = 'token';
        ui.tokenList = true;
        ui.tab = 'tokens';
      }
      drag = { kind: 'token', id: tok.id, sx: p.x, sy: p.y, x0: tok.x, y0: tok.y, moved: false };
    } else if (hit) {
      ui.token = null;
      ui.pin = hit.id;
      ui.tab = 'pins';
      drag = { kind: 'pin', id: hit.id, sx: p.x, sy: p.y, x0: hit.x, y0: hit.y, moved: false };
    } else if (e.button === 0 && !spaceDown && ui.tool === 'pin') {
      const m = toMap(p);
      if (m.x < 0 || m.y < 0 || m.x > 1 || m.y > 1) return;
      const id = crypto.randomUUID();
      dispatch('maps', 'addPin', { path, pin: { id, x: m.x, y: m.y, title: '', note: '', color: ui.pinColor, icon: ui.pinIcon, shown: ui.pinShown } });
      ui.pin = id;
      focusTitle = true;
    } else if ((e.button === 0 || e.button === 2) && !spaceDown && ui.tool === 'cover') {
      // A click lifts the topmost roof or storey there, then goes down underground; the right button goes back a step.
      const m = toMap(p);
      const step = coverStep(data.covers ?? [], m.x, m.y, e.button === 2);
      if (step) dispatch('maps', 'liftCover', { path, ...step });
    } else if (e.button === 1 || spaceDown || ui.tool === 'pan') {
      drag = { kind: 'pan', sx: p.x, sy: p.y, ox: xf.ox, oy: xf.oy };
    } else if (ui.tool === 'reveal' || ui.tool === 'hide') {
      const m = toMap(p);
      const op: Extract<FogOp, { kind: 'brush' }> = {
        mode: ui.tool === 'reveal' ? 'reveal' : 'hide',
        kind: 'brush',
        r: (ui.brush * dpr()) / xf.s / img.w,
        points: [m.x, m.y],
      };
      drag = { kind: 'brush', mask: masking ? mask : undefined, op, lx: p.x, ly: p.y };
      applyFogOp(drag.mask ?? fog, { ...op, points: [m.x, m.y] }, drag.mask ? '#25dfd2' : '#000');
    } else if (ui.tool === 'revealRect' || ui.tool === 'hideRect') {
      drag = { kind: 'rect', mask: masking ? mask : undefined, mode: ui.tool === 'revealRect' ? 'reveal' : 'hide', x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    } else if (ui.tool === 'view') {
      ui.follow = false;
      const h = handleAt(p);
      const r0 = frame();
      drag = h && r0 ? { kind: 'resize', handle: h, r0 } : { kind: 'view', sx: p.x, sy: p.y, view0: data.view };
    } else if (ui.tool === 'grid') {
      drag = { kind: 'grid', sx: p.x, sy: p.y, ox: data.grid.ox ?? 0, oy: data.grid.oy ?? 0 };
    }
    draw();
  }

  function move(e: PointerEvent) {
    const p = at(e);
    pointer = p;
    cornerCursor = cornerAt(p)?.cursor;
    overZone = !!featureAt(p) || !!lampAt(p) || !!(localEffects && img && fieldAt(zones, toMap(p), img, 10 * dpr() / xf.s, true));
    hoverToken = drag ? null : (tokenAt(p)?.id ?? null);
    if (!drag) hoverHandle = ui.tool === 'view' && !spaceDown ? handleAt(p) : null;
    if (!drag)
      overPin =
        !spaceDown &&
        ((playing && (!!doorAt(p) || !!pinAt(p))) || (ui.tool === 'trigger' && !!triggerAt(p)) || ((ui.tool === 'pin' || ui.tool === 'pan') && !!pinAt(p)) || ((ui.tool === 'token' || ui.tool === 'pan') && !!tokenAt(p)));
    if (!drag || !img || !fog) return draw();
    if (drag.kind === 'trigger' || drag.kind === 'door') {
      if (Math.hypot(p.x - drag.sx, p.y - drag.sy) <= 5 * dpr()) return;
      drag = { kind: 'pan', sx: drag.sx, sy: drag.sy, ox: xf.ox, oy: xf.oy };
    }
    if (drag.kind === 'box') {
      drag = { ...drag, end: p };
      return redraw();
    }
    if (drag.kind === 'moveSelection') {
      if (!drag.delta && distance(drag.start, p) < 4 * dpr()) return;
      const start = toMap(drag.start), end = toMap(p);
      let x = end.x - start.x, y = end.y - start.y;
      if (tactical && data?.grid.on && shapeOf(data.grid) === 'square' && selectedBoxIn(drag.ids)) {
        const step = img.w / data.grid.cells;
        x = Math.round(x * img.w / step) * step / img.w;
        y = Math.round(y * img.h / step) * step / img.h;
      }
      drag = { ...drag, delta: { x, y } };
      return redraw();
    }
    if (drag.kind === 'shiftFeature' && data) {
      const { original, start } = drag;
      const m = toMap(p);
      if (drag.corner) {
        if (drag.f === original && distance(pixel(start, img), pixel(m, img)) * xf.s < 4*dpr()) return;
        const box = dragBox(drag.corner, m, !!original.square, img, data.grid);
        if (box) drag = { ...drag, f: { ...original, ...box } };
        return redraw();
      }
      if (original.kind === 'light' && drag.f === original &&
          distance(pixel(start, img), pixel(m, img)) * xf.s < 4 * dpr()) return;
      let center = { x: original.a.x + m.x - start.x, y: original.a.y + m.y - start.y };
      const grid = data.grid;
      if (boxRatio(original) && grid.on && shapeOf(grid) === 'square') {
        const size = Math.round(lengthInCells(original, img, grid.cells) * 2);
        center = snap(center.x, center.y, size, grid, img, Math.round(size * boxRatio(original)));
      }
      drag = { ...drag, f: moveField(original, center) };
      return redraw();
    }
    if (drag.kind === 'tactic') {
      const m = toMap(p);
      if (drag.box) {
        if (distance(pixel(drag.start, img), pixel(m, img)) * xf.s < 4*dpr()) return;
        const box = dragBox(drag.start, m, drag.box === 'square', img, data!.grid);
        drag = box ? { ...drag, invalid: false, f: { ...drag.f, ...box } }
          : { ...drag, invalid: true };
      } else {
        drag = { ...drag, f: { ...drag.f, b: endpoint(m, drag.f.kind) } };
      }
      return draw();
    }
    if (drag.kind === 'pan') {
      xf = { ...xf, ox: drag.ox + p.x - drag.sx, oy: drag.oy + p.y - drag.sy };
      return redraw();
    } else if (drag.kind === 'brush') {
      // Новая точка — не чаще, чем раз в 3 точки экрана: мазок остаётся лёгким.
      if (Math.hypot(p.x - drag.lx, p.y - drag.ly) < 3 * dpr()) return;
      const a = toMap({ x: drag.lx, y: drag.ly });
      const b = toMap(p);
      drag.op.points.push(b.x, b.y);
      applyFogOp(drag.mask ?? fog, { ...drag.op, points: [a.x, a.y, b.x, b.y] }, drag.mask ? '#25dfd2' : '#000');
      drag = { ...drag, lx: p.x, ly: p.y };
    } else if (drag.kind === 'rect') {
      drag = { ...drag, x1: p.x, y1: p.y };
    } else if (drag.kind === 'pin') {
      // Сдвиг меньше 3 точек — это был щелчок, метка остаётся на месте.
      if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 3 * dpr()) return;
      // Рука двигает карту, метки тащит только их инструмент.
      if (ui.tool !== 'pin') return;
      drag = { ...drag, moved: true };
      const clamp = (v: number) => Math.min(1, Math.max(0, v));
      pinPreview = {
        id: drag.id,
        x: clamp(drag.x0 + (p.x - drag.sx) / xf.s / img.w),
        y: clamp(drag.y0 + (p.y - drag.sy) / xf.s / img.h),
      };
    } else if (drag.kind === 'token') {
      if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 3 * dpr()) return;
      if (ui.tool !== 'token') return;
      drag = { ...drag, moved: true };
      tokenPreview = { id: drag.id, x: drag.x0 + (p.x - drag.sx) / xf.s / img.w, y: drag.y0 + (p.y - drag.sy) / xf.s / img.h };
      // Update the local mixer during a drag without persisting every pointer move.
      if (!previewTimer && path && ms.current === path && pins.some(p => p.sound)) {
        previewTimer = setTimeout(() => {
          previewTimer = undefined;
          if (path && tokenPreview) audio.listener = { path, ...tokenPreview };
        }, 75);
      }
    } else if (drag.kind === 'grid' && data) {
      // The offset is a fraction of the pattern's period (for hexes it is longer than a cell along one axis).
      const { px, py } = periodOf(data.grid, img.w);
      const frac = (v: number) => ((v % 1) + 1) % 1;
      gridPreview = { ox: frac(drag.ox + (p.x - drag.sx) / (px * xf.s)), oy: frac(drag.oy + (p.y - drag.sy) / (py * xf.s)) };
    } else if (drag.kind === 'resize') {
      viewPreview = toView(resized(drag.r0, drag.handle, p));
    } else if (drag.kind === 'view') {
      const dx = (p.x - drag.sx) / xf.s / img.w;
      const dy = (p.y - drag.sy) / xf.s / img.h;
      viewPreview = { ...drag.view0, x: drag.view0.x + dx, y: drag.view0.y + dy };
    }
    draw();
  }

  // A draft never touches map data until the GM has picked both endpoints.
  let passage = $state<{ source: string; entry?: Point; bothWays: boolean; wholeParty: boolean } | null>(null);
  let savingPassage = $state(false);
  let passageError = $state(false);
  let created = $state<{ source: string; id: string } | null>(null);
  const createdPin = $derived(created?.source === path ? pins.find(p => p.id === created?.id) : undefined);
  const choosingMap = $derived(passage?.entry && path === passage.source);

  function startPassage() {
    selection = [];
    if (!path) return;
    openTab('pins');
    ui.pinList = ui.follow = false;
    ui.pin = ui.token = null;
    passageError = teleportError = false;
    passage = { source: path, bothWays: true, wholeParty: true };
  }

  function cancelPassage() {
    if (passage && known.has(passage.source)) ui.selected = passage.source;
    passage = null;
    passageError = false;
  }

  $effect(() => {
    if (passage && (!known.has(passage.source) || (!passage.entry && path !== passage.source))) passage = null;
  });

  async function placePassage(point: Point) {
    const draft = passage;
    if (!draft || !path || savingPassage || ![point.x, point.y].every(n => n >= 0 && n <= 1)) return;
    if (!draft.entry) {
      if (known.size > 1) draft.entry = point;
      return;
    }
    const source = draft.source;
    if (source === path) return;
    const id = crypto.randomUUID();
    savingPassage = true;
    passageError = false;
    try {
      const result = await dispatch('maps', 'createPassage', {
        from: { id, path: source, x: draft.entry.x, y: draft.entry.y, title: mapName(path) },
        to: { id: crypto.randomUUID(), path, ...point,
          title: draft.bothWays ? mapName(source) : t('maps.passage.arrival') + ' ' + mapName(source) },
        bothWays: draft.bothWays, wholeParty: draft.wholeParty,
      });
      if (draft !== passage) return;
      if (!result.maps.maps[source]?.pins.some(p => p.id === id)) {
        passageError = true;
        return;
      }
      passage = null;
      ui.selected = source;
      ui.tool = 'trigger';
      created = { source, id };
    } catch (error) {
      console.error(error);
      passageError = true;
    } finally {
      savingPassage = false;
    }
  }

  let firing = $state(false);
  async function manual(pin: Pin) {
    if (!path || firing || !ready(pin)) return;
    triggerError = false;
    teleportError = false;
    if (pin.trigger?.destination) await teleport(path, pin, null);
    else await fire(path, pin, true);
  }
  let triggerError = $state(false);
  let teleportError = $state(false);

  async function teleport(map: string, pin: Pin, id: string | null) {
    const dest = pin.trigger?.destination;
    if (!dest || firing) return;
    firing = true;
    try {
      const sound = pin.trigger?.sfx;
      if (sound) await loadBuiltin();
      const exit = ms.maps[dest.path]?.pins.find(p => p.id === dest.pinId);
      if (!known.has(dest.path) || !exit || (id !== null && ms.current !== map)) {
        teleportError = true;
        return;
      }
      const party = pin.trigger?.wholeParty ? partyIds(tokens) : [];
      const result = await dispatch('maps', 'teleport', { path: map, id, entrance: pin.id, party });
      const lead = id ?? party[0];
      const arrived = result.maps.maps[dest.path]?.tokens.find(t => t.id === lead);
      if (result.maps.current !== dest.path || (lead && (arrived?.x !== exit.x || arrived.y !== exit.y))) {
        teleportError = true;
        return;
      }
      created = null;
      ui.selected = dest.path;
      if (sound && builtin.sfx.includes(sound)) await dispatch('sounds', 'play', { path: sound });
    } catch (error) {
      console.error(error);
      teleportError = true;
    } finally {
      firing = false;
    }
  }

  async function fire(map: string, pin: Pin, manual = false) {
    const tr = pin.trigger;
    if (!tr || !ready(pin) || firing || (!manual && ms.current !== map)) return;
    firing = true;
    try {
      if (tr.sfx) await loadBuiltin();
      if (!manual && ms.current !== map) return;
      const scene = tr.scene && scenesFor(app.scenes, app.adventures).find(sc => sc.id === pin.sceneId);
      if ((tr.scene && !scene) || (tr.sfx && !builtin.sfx.includes(tr.sfx))) {
        triggerError = true;
        return;
      }
      if (tr.sfx) await dispatch('sounds', 'play', { path: tr.sfx });
      if (scene) await activate(app, scene);
      if (!tr.repeat) await dispatch('maps', 'updatePin', { path: map, id: pin.id, changes: { trigger: { ...tr, spent: true } } });
    } catch (error) {
      console.error(error);
      triggerError = true;
    } finally {
      firing = false;
    }
  }

  function cancelPointer() {
    if (drag?.kind === 'token') {
      drag = null;
      tokenPreview = null;
      clearListener();
      return draw();
    }
    if (drag?.kind === 'door' || drag?.kind === 'trigger' || drag?.kind === 'tactic' || drag?.kind === 'box' || drag?.kind === 'moveSelection' || drag?.kind === 'shiftFeature') drag = null;
    void up();
  }

  async function up(e?: PointerEvent) {
    const d = drag;
    drag = null;
    if (!d || !path || !img) return draw();
    if (playing && d.kind === 'token' && e) ui.token = d.id;
    if (playing && d.kind === 'pan' && e && !spaceDown && e.button === 0 &&
        Math.hypot(at(e).x - d.sx, at(e).y - d.sy) < 3 * dpr()) ui.token = null;
    if (d.kind === 'door') {
      if (e && playing && !spaceDown && doorAt(at(e))?.id === d.id) await tactic({ toggle: d.id });
      return;
    }
    if (d.kind === 'trigger') {
      if (!e || spaceDown || (!playing && ui.tool !== 'trigger') || e.button !== 0) return;
      const p = at(e);
      const hit = playing ? pinAt(p) : triggerAt(p);
      if (hit?.id === d.id && Math.hypot(p.x - d.sx, p.y - d.sy) <= 5 * dpr()) await manual(hit);
      return;
    }
    if (d.kind === 'box') {
      selection = distance(d.start, d.end) < 4 * dpr() ? d.base
        : [...new Set([...d.base, ...inBox(d.start, d.end)])];
    } else if (d.kind === 'moveSelection') {
      selection = [...d.ids];
      if (d.delta) await tactic({ moveSelection: selection, delta: d.delta, templates: tactical });
    } else if (d.kind === 'shiftFeature') {
      if (d.corner && d.original !== d.f) await tactic({ resizeBox: d.f.id, box: d.f });
      else if (d.original === d.f && d.f.kind === 'light' && e) await tactic({ toggleLight: d.f.id });
      else if (d.original !== d.f) await tactic({ moveField: d.f.id, center: d.f.a });
    } else if (d.kind === 'tactic') {
      if (d.invalid) return draw();
      const { a, b, kind } = d.f;
      if (boxRatio(d.f) || distance(pixel(a, img), pixel(b, img)) * xf.s > 4 * dpr()) {
        await tactic({ add: d.f });
        if (kind === 'door' || kind === 'wall' || template(d.f)) selection = [d.f.id];
        if (field(d.f)) zoneId = d.f.id;
      } else if (tactical) {
        const hit = templateAt(editable, d.start, img, 8*dpr()/xf.s, true);
        selection = hit ? [hit.id] : [];
      } else if (lighting) selection = [];
    } else if (d.kind === 'brush') {
      if (d.mask) await maskOp(d.op);
      else await dispatch('maps', 'addFog', { path, op: d.op });
    } else if (d.kind === 'rect') {
      const a = toMap({ x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1) });
      const b = toMap({ x: Math.max(d.x0, d.x1), y: Math.max(d.y0, d.y1) });
      if (b.x - a.x > 0.002 && b.y - a.y > 0.002) {
        const op: FogOp = { mode: d.mode, kind: 'rect', x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
        if (d.mask) await maskOp(op);
        else await dispatch('maps', 'addFog', { path, op });
      }
    } else if (d.kind === 'pin' && pinPreview) {
      const pv = pinPreview;
      await dispatch('maps', 'updatePin', { path, id: pv.id, changes: { x: pv.x, y: pv.y } });
      pinPreview = null;
    } else if (d.kind === 'token' && tokenPreview && data) {
      const tv = tokenPreview;
      const map = path;
      const t = tokens.find((x) => x.id === tv.id);
      const at = data.grid.on && t ? snap(tv.x, tv.y, t.size, data.grid, img) : tv;
      const entry = shown && t ? enteredPin(pins, t, at, data.grid.cells, img.h / img.w) : undefined;
      triggerError = false;
      teleportError = false;
      try {
        if (entry?.trigger?.destination) {
          await teleport(map, entry, tv.id);
        } else {
          await dispatch('maps', 'updateToken', { path, id: tv.id, changes: { x: at.x, y: at.y } });
        }
      } finally {
        tokenPreview = null;
        clearListener();
      }
      if (entry && !entry.trigger?.destination) await fire(map, entry);
    } else if (d.kind === 'grid' && gridPreview) {
      await dispatch('maps', 'setGrid', { path, grid: gridPreview });
      gridPreview = null;
    } else if ((d.kind === 'view' || d.kind === 'resize') && viewPreview) {
      await dispatch('maps', 'setView', { path, view: viewPreview });
      viewPreview = null;
    }
    draw();
  }

  function wheel(e: WheelEvent) {
    if (!img) return;
    e.preventDefault();
    const p = at(e);
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    const s = Math.min(Math.max(xf.s * k, 0.02), 20);
    const f = s / xf.s;
    xf = { s, ox: p.x - (p.x - xf.ox) * f, oy: p.y - (p.y - xf.oy) * f };
    redraw();
  }

  function leave() {
    pointer = null;
    cornerCursor = undefined;
    overZone = false;
    hoverToken = null;
    draw();
  }

  // ---- Клавиатура: пробел — рука, ⌘Z — отменить ----
  const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLElement && e.target.isContentEditable);

  function keydown(e: KeyboardEvent) {
    if (passage && e.key === 'Escape' && !savingPassage) {
      e.preventDefault();
      cancelPassage();
      return;
    }
    if (typing(e) || (passage && e.code !== 'Space')) return;
    if (e.key === 'Escape' && (drag?.kind === 'tactic' || drag?.kind === 'box' || drag?.kind === 'moveSelection' || drag?.kind === 'shiftFeature' || selectedZone || selected.length)) {
      drag = null;
      selection = [];
      zoneId = undefined;
      draw();
    } else if (selected.length && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      deleteSelection();
    } else if (localEffects && (e.key === 'Delete' || e.key === 'Backspace')) {
      e.preventDefault();
      deleteZone();
    } else if (e.key === 'Escape' && (placing || ui.pin || ui.token)) {
      placing = null;
      ui.pin = null;
      ui.token = null;
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.tab === 'pins' && pin && path) {
      e.preventDefault();
      removePin(pin);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.tab === 'tokens' && ui.token && path) {
      e.preventDefault();
      dispatch('maps', 'removeToken', { path, id: ui.token });
      ui.token = null;
    } else if (e.code === 'Space') {
      e.preventDefault();
      spaceDown = true;
    } else if ((e.metaKey || e.ctrlKey) && !e.altKey && path) {
      const z = e.code === 'KeyZ' || e.key.toLowerCase() === 'z';
      const y = e.ctrlKey && (e.code === 'KeyY' || e.key.toLowerCase() === 'y');
      if (!z && !y) return;
      e.preventDefault();
      historyStep(e.shiftKey || y ? 'redo' : 'undo');
    }
  }

  function keyup(e: KeyboardEvent) {
    if (e.code === 'Space') spaceDown = false;
  }

  // canvas появляется, только когда есть карта.
  $effect(() => {
    const c = canvas;
    if (!c) return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(c);
    return () => ro.disconnect();
  });

  // ---- Метки ----
  let focusTitle = $state(false);

  function removePin(p: Pin) {
    if (!path) return;
    if ((p.title || p.note) && !confirm(t('maps.confirmDeletePin', { name: p.title ? ` ${t('common.quote', { text: p.title })}` : '' }))) return;
    if (ui.pin === p.id) ui.pin = null;
    dispatch('maps', 'removePin', { path, id: p.id });
  }

  // Показать метку в середине окна (из списка меток).
  function centerOn(p: Pin) {
    if (!img || !canvas) return;
    ui.pin = p.id;
    xf = { ...xf, ox: canvas.width / 2 - p.x * img.w * xf.s, oy: canvas.height / 2 - p.y * img.h * xf.s };
    draw();
  }

  // ---- Жетоны ----
  // Масштаб жетонов с учётом ползунка, который сейчас тянут.
  const live = (d: MapData): MapData => (ui.tokenScale === null ? d : { ...d, tokenScale: ui.tokenScale });
  type NewToken = Omit<MapToken, 'id' | 'x' | 'y'>;

  // Поставить жетоны в середине того, что видят игроки (сначала партия), на свободные места: по кольцам вокруг
  // середины, занятые жетонами клетки пропускаются. С сеткой — по клеткам.
  function placeTokens(list: NewToken[]) {
    if (!path || !data || !img || !list.length) return;
    const d = data;
    const im = img;
    const sorted = [...list].sort((a, b) => Number(b.side === 'party') - Number(a.side === 'party'));
    const cell = tokenCell(live(d), im.w);
    const step = cell * 1.2;
    const cx = (d.view.x + d.view.w / 2) * im.w;
    const cy = (d.view.y + d.view.h / 2) * im.h;
    const taken = d.tokens.map((t) => ({ x: t.x * im.w, y: t.y * im.h, r: (t.size * cell) / 2 }));
    const free = (x: number, y: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.y - y) >= (t.r + r) * 0.95);
    const tokens: MapToken[] = [];
    for (const t of sorted) {
      const r = (t.size * cell) / 2;
      let at = { x: cx / im.w, y: cy / im.h };
      search: for (let ring = 0; ring < 40; ring++) {
        for (let dy = -ring; dy <= ring; dy++) {
          for (let dx = -ring; dx <= ring; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
            const p = { x: (cx + dx * step * t.size) / im.w, y: (cy + dy * step * t.size) / im.h };
            const q = d.grid.on ? snap(p.x, p.y, t.size, d.grid, im) : p;
            if (q.x < 0 || q.y < 0 || q.x > 1 || q.y > 1) continue;
            if (free(q.x * im.w, q.y * im.h, r)) {
              at = q;
              break search;
            }
          }
        }
      }
      taken.push({ x: at.x * im.w, y: at.y * im.h, r });
      tokens.push({ id: crypto.randomUUID(), ...at, ...t });
    }
    dispatch('maps', 'addTokens', { path, tokens });
  }

  // Участники текущего боя, которых ещё нет на этой карте. Жетон, уже стоящий без боя с тем же именем (например,
  // герой, поставленный «Партией»), не дублируется, а привязывается к участнику; сначала — с тем же портретом.
  async function addFight() {
    if (!data || !path) return;
    const on = new Set(data.tokens.map((t) => t.combatant));
    const loose = data.tokens.filter((t) => !t.combatant);
    const fresh: NewToken[] = [];
    for (const c of app.initiative.combatants) {
      if (on.has(c.id)) continue;
      const same = loose.findIndex((t) => t.name === c.name && t.portrait === c.portrait);
      const i = same >= 0 ? same : loose.findIndex((t) => t.name === c.name);
      if (i >= 0) {
        await dispatch('maps', 'updateToken', { path, id: loose[i]!.id, changes: { combatant: c.id } });
        loose.splice(i, 1);
      } else fresh.push({ size: 1, name: c.name, portrait: c.portrait, side: c.side, hidden: false, combatant: c.id });
    }
    placeTokens(fresh);
  }

  // Жетон по карточке (NPC, монстр, герой) — без боя.
  function addCard(c: CardSummary) {
    placeTokens([{ size: 1, name: c.name, portrait: c.portrait ? cardAsset(c.ref.scope, c.portrait) : null, side: c.side, hidden: false }]);
  }

  // Партия текущего приключения: карточки персонажей игроков и портреты из папок партии, кого ещё нет на карте.
  async function addParty() {
    if (!data) return;
    const list = (await partyTokens(app)).filter((p) => !data!.tokens.some((t) => t.name === p.name && t.portrait === p.portrait));
    placeTokens(list);
    return list.length;
  }

  // ---- Кнопки ----
  // What the master sees here, as the players' view.
  function mine(): MapView | null {
    if (!img || !canvas) return null;
    return { x: -xf.ox / xf.s / img.w, y: -xf.oy / xf.s / img.h, w: canvas.width / xf.s / img.w, h: canvas.height / xf.s / img.h };
  }

  // «Like mine» held down: every move and zoom here goes to the players once it settles (sending each step would
  // send the whole state to every window many times a second).
  let followTimer: ReturnType<typeof setTimeout> | null = null;
  function followSoon() {
    if (followTimer) clearTimeout(followTimer);
    followTimer = setTimeout(() => {
      followTimer = null;
      const v = mine();
      const cur = data?.view;
      if (!ui.follow || !v || !path || !cur) return;
      const same = Math.abs(v.x - cur.x) + Math.abs(v.y - cur.y) + Math.abs(v.w - cur.w) + Math.abs(v.h - cur.h) < 1e-4;
      if (!same) dispatch('maps', 'setView', { path, view: v });
    }, 150);
  }

  // The grid's shape, or none (the grid off).
  function setShape(shape: GridShape | null) {
    if (!path) return;
    if (!shape && ui.tool === 'grid') ui.tool = 'pan';
    dispatch('maps', 'setGrid', { path, grid: shape ? { on: true, shape } : { on: false } });
  }

  function toggleFollow() {
    ui.follow = !ui.follow;
    // The frame tool would end following on the first drag: the hand moves the map.
    if (ui.follow) {
      ui.tool = 'pan';
      followSoon();
    }
  }

  // Tokens: how many of the fight are not on the map, the size slider, «Party» with nothing to add.
  const missing = $derived(data ? app.initiative.combatants.filter((c) => !data.tokens.some((t) => t.combatant === c.id)).length : 0);
  const shownScale = $derived(ui.tokenScale ?? data?.tokenScale ?? 1);
  let partyStatus = $state('');
  async function partyClick() {
    const n = await addParty();
    partyStatus = n ? '' : t('maps.allParty');
    if (partyStatus) setTimeout(() => (partyStatus = ''), 3000);
  }

  function resetFog(base: 'hidden' | 'revealed') {
    if (!path) return;
    const what = base === 'hidden' ? t('maps.hideAll') : t('maps.revealAllQ');
    if (confirm(t('maps.resetConfirm', { what }))) dispatch('maps', 'resetFog', { path, base });
  }

  const cursor = $derived(
    playing ? (drag ? 'grabbing' : overPin && !spaceDown ? 'pointer' : 'grab') :
    cornerCursor && (tactical || localEffects) && !spaceDown && (single || selectedZone) ? cornerCursor :
    drag?.kind === 'shiftFeature' || drag?.kind === 'moveSelection' ? 'grabbing' :
    overZone && !spaceDown && (lighting || tactical || (localEffects && zoneMode !== 'erase')) ? 'grab' :
    (passage || placingVortex || ui.tool === 'drawTactic' || ui.tool === 'select') && !spaceDown ? 'crosshair' :
    drag?.kind === 'resize'
      ? HANDLE_CURSOR[drag.handle]
      : hoverHandle && !drag
        ? HANDLE_CURSOR[hoverHandle]
        : drag?.kind === 'pin' || drag?.kind === 'token'
      ? ui.tool === 'pin' || ui.tool === 'token' ? 'grabbing' : 'pointer'
      : overPin
        ? ui.tool === 'pin' || ui.tool === 'token' ? 'grab' : 'pointer'
        : spaceDown || ui.tool === 'pan'
      ? drag?.kind === 'pan'
        ? 'grabbing'
        : 'grab'
      : ui.tool === 'reveal' || ui.tool === 'hide'
        ? 'none'
        : ui.tool === 'view' || ui.tool === 'grid'
          ? 'move'
          : 'crosshair'
  );
</script>

<svelte:window onkeydown={keydown} onkeyup={keyup} />

<div class="editor">
  {#if path && data}
    <header class="toolbar">
      <div class="tabs-row">
        <strong class="map-name" title={path}>{mapName(path)}</strong>
        <span class="map-status" class:live={shown}>
          {shown ? t('maps.play.live') : t('maps.play.draft')}
        </span>
        <div class="spacer"></div>
        {#if !passage}
          <div class="seg labeled history">
            <button title={hint(t('maps.undo'), 'mapUndo')} aria-label={t('maps.undo')}
              disabled={!ms.history?.[path]?.undo} onclick={() => historyStep('undo')}><Undo2 size={16} />{t('maps.undo')}</button>
            <button title={hint(t('maps.redo'), 'mapRedo')} aria-label={t('maps.redo')}
              disabled={!ms.history?.[path]?.redo} onclick={() => historyStep('redo')}><Redo2 size={16} />{t('maps.redo')}</button>
          </div>
          <button class="btn show" onclick={startPassage}><DoorOpen size={15} />{t('maps.passage.create')}</button>
        {/if}
        <button class="btn show" disabled={!!passage} class:primary={!shown} onclick={() => dispatch('maps', shown ? 'clear' : 'show', { path })}>
          {#if shown}<EyeOff size={14} /> {t('maps.removeFromPlayers')}{:else}<Eye size={14} /> {t('maps.showToPlayers')}{/if}
        </button>
        <!-- As on other things' pages: delete right here (the action asks; the file goes to the app's trash). -->
        <button class="icon-btn" title={t('maps.toTrash')} onclick={() => dispatch('vault', 'trash', { paths: [path] })}><Trash2 size={15} /></button>
      </div>

      {#if !passage}
        <nav class="tabs">
          {#each tabs as tab (tab.id)}
            <button disabled={savingPassage} class:active={ui.tab === tab.id} onclick={() => openTab(tab.id)}>
              <tab.icon size={14} /> {t(`maps.tab.${tab.id}`)}
              {#if tab.id === 'tokens' && data.tokens.length}<span class="count">{data.tokens.length}</span>{/if}
              {#if tab.id === 'pins' && pins.length}<span class="count">{pins.length}</span>{/if}
            </button>
          {/each}
        </nav>
      {/if}
      {#if passage}
        <div class="options passage">
          <DoorOpen size={16} />
          {#if known.size < 2}
            <span>{t('maps.passage.empty')}</span>
          {:else}
            {#if !passage.entry}
              <strong>{t('maps.passage.entrance')}</strong>
            {:else}
              <strong>{t(choosingMap ? 'maps.passage.choose' : 'maps.passage.exit')}</strong>
              <select aria-label={t('maps.passage.choose')} value={choosingMap ? '' : path}
                onchange={e => { if (e.currentTarget.value) ui.selected = e.currentTarget.value; }}>
                <option disabled value="">{t('maps.passage.select')}</option>
                {#each groups as group}
                  <optgroup label={group.title}>
                    {#each group.items as file}
                      {#if file !== passage.source}
                        <option value={file} title={file}>{mapName(file)}</option>
                      {/if}
                    {/each}
                  </optgroup>
                {/each}
              </select>
            {/if}
            <label title={t(passage.wholeParty ? 'maps.wholePartyHint' : 'maps.singleHint')}><input type="checkbox" bind:checked={passage.wholeParty} />{t('maps.wholeParty')}</label>
            <label><input type="checkbox" bind:checked={passage.bothWays} />{t('maps.passage.return')}</label>
          {/if}
          <button class="btn" disabled={savingPassage} onclick={cancelPassage}>{t('maps.passage.cancel')}</button>
          {#if passageError}<strong role="alert">{t('maps.passage.error')}</strong>{/if}
          {#if path !== passage.source && data.fog.base === 'hidden' && !data.fog.ops.length}
            <span>{t('maps.passage.fog')}</span>
          {/if}
        </div>
      {:else}
      <div class="options" class:tactical={lighting || ui.tab === 'tactics'} class:weather={ui.tab === 'weather'}>
        {#if TAB_TOOLS[ui.tab].length}
          <div class="seg" class:labeled={ui.tab === 'fog' || ui.tab === 'pins' || ui.tab === 'tokens'}>
            {#each TAB_TOOLS[ui.tab] as tool (tool.id)}
              <button class:active={ui.tool === tool.id} aria-pressed={ui.tool === tool.id} disabled={tool.id === 'grid' && !data.grid.on}
                aria-label={t(`maps.tool.${tool.id}`)} title={t(`maps.tool.${tool.id}`)}
                onclick={() => { placing = null; selection = []; ui.tool = tool.id; }}>
                <tool.icon size={15} />
                {#if tool.id === 'pin' || tool.id === 'token' || tool.id === 'hide' || tool.id === 'reveal' || tool.id === 'hideRect' || tool.id === 'revealRect'}
                  {t(`maps.short.${tool.id}`)}
                {/if}
              </button>
            {/each}
          </div>
        {/if}

        {#if playing}
          {#if selectedToken}
            <strong class="map-name">{selectedToken.name}</strong>
            <button class="btn" class:on={selectedToken.torch?.lit} onclick={() => toggleTorch(selectedToken)}>
              <Flame size={14} />{t(selectedToken.torch?.lit ? 'maps.torch.off' : 'maps.torch.on')}
            </button>
            <button class="btn" onclick={() => openTab('tokens')}>{t('maps.play.token')}</button>
          {:else}
            <span class="note">{t(tokens.length ? 'maps.play.drag' : 'maps.play.pan')}</span>
            {#if hasDoors}<span class="note">{t('maps.play.doors')}</span>{/if}
            {#if !tokens.length}
              <button class="btn" onclick={() => openTab('tokens')}><UsersRound size={14} />{t('maps.play.add')}</button>
            {/if}
          {/if}
          {#if passagePins.length === 1}
            {@const gate = passagePins[0]!}
            <button class="btn route" disabled={firing} onclick={() => manual(gate.pin)}>
              <DoorOpen size={14}/>{t('maps.passage.go')} · {gate.name}
            </button>
          {:else if passagePins.length > 1}
            <select aria-label={t('maps.passage.go')} onchange={e => {
              const gate = passagePins.find(p => p.pin.id === e.currentTarget.value);
              e.currentTarget.value = '';
              if (gate) manual(gate.pin);
            }} disabled={firing}>
              <option value="">{t('maps.passage.go')}…</option>
              {#each passagePins as gate}
                <option value={gate.pin.id}>{gate.name}{gate.pin.title && gate.pin.title !== gate.name ? ' · ' + gate.pin.title : ''}</option>
              {/each}
            </select>
          {/if}
          {#if pins.some(ready)}
            <button class="btn" onclick={() => { openTab('pins'); ui.tool = 'trigger'; ui.pinList = false; ui.pin = null; }}>
              <Zap size={14} />{t('maps.manualMode')}
            </button>
          {/if}
        {:else if lighting || ui.tab === 'tactics'}
          <div class="seg labeled">
            {#each (lighting ? lightingTools : modes) as kind}
              <button class:active={mode === kind && ui.tool === 'drawTactic'} aria-pressed={mode === kind && ui.tool === 'drawTactic'}
                onclick={() => {
                  selection = [];
                  if (kind === 'wall' || kind === 'door' || kind === 'light') lightingMode = kind;
                  else if (kind === 'erase' && lighting) lightingMode = kind;
                  else templateMode = kind;
                  ui.tool = 'drawTactic';
                }}>{t(`maps.tactics.${kind}`)}</button>
            {/each}
          </div>
          {#if mode === 'light' && ui.tool === 'drawTactic'}
            <input type="color" aria-label={t('maps.tactics.light')} bind:value={lightColor} />
          {/if}
          {#if lighting}
            {#if selected.length}
              {#if single?.kind === 'door'}
                <button class="btn" onclick={() => single && tactic({ toggle: single.id })}>
                  <DoorOpen size={14}/>{t(single.open ? 'maps.closeDoor' : 'maps.openDoor')}
                </button>
              {:else if single?.kind === 'light'}
                <button class="btn" onclick={() => single && tactic({ toggleLight: single.id })}>
                  <Flame size={14}/>{t(single.extinguished ? 'maps.lightOn' : 'maps.lightOff')}
                </button>
              {/if}
              <button class="btn" onclick={deleteSelection}><Trash2 size={14}/>
                {single?.kind === 'door' ? t('maps.deleteDoor') : single?.kind === 'wall' ? t('maps.deleteWall') : t('maps.zone.remove')}
                {#if selected.length > 1} ({selected.length}){/if}
              </button>
            {/if}
            <div class="light-row">
              <label><input type="checkbox" checked={!!data.tactics?.night}
                onchange={e => tactic({ settings: { night: e.currentTarget.checked } })} />{t('maps.tactics.night')}</label>
              {#if data.tactics?.night}
                <label>{t('maps.tactics.opacity')} <input type="number" min="0" max="100" value={opacity(data.tactics.nightOpacity)}
                  onchange={e => tactic({ settings: { nightOpacity: opacity(e.currentTarget.valueAsNumber) } })} />%</label>
              {/if}
              <label><input type="checkbox" checked={!!data.tactics?.vision}
                onchange={e => tactic({ settings: { vision: e.currentTarget.checked } })} />{t('maps.tactics.vision')}</label>
              {#if data.tactics?.vision}
                <label>{t('maps.tactics.range')} <input type="number" min="1" max="60" value={data.tactics.range ?? 6}
                  onchange={e => tactic({ settings: { range: e.currentTarget.valueAsNumber || 6 } })} /></label>
                {#if data.tactics.night}
                  <label><input type="checkbox" checked={!!data.tactics.requireLight}
                    onchange={e => tactic({ settings: { requireLight: e.currentTarget.checked } })} />{t('maps.tactics.requireLight')}</label>
                {/if}
                <label title={t('maps.tactics.memoryHint')}><input type="checkbox" checked={!!data.tactics.remember}
                  onchange={e => tactic({ memory: e.currentTarget.checked ? 'enable' : 'disable', id: crypto.randomUUID() })} />{t('maps.tactics.memory')}</label>
                {#if data.tactics.remember}
                  <button class="btn" onclick={() => {
                    if (confirm(t('maps.tactics.forgetQ'))) tactic({ memory: 'reset', id: crypto.randomUUID() });
                  }}><RotateCcw size={14} />{t('maps.tactics.forget')}</button>
                {/if}
              {/if}
            </div>
            <small>{t(ui.tool === 'select' ? 'maps.selectHint' : ui.tool === 'pan' ? 'maps.play.lighting' : mode === 'door' ? 'maps.play.door' : mode === 'wall' ? 'maps.play.wall'
              : mode === 'light' ? 'maps.tactics.lightHint' : 'maps.tactics.eraseHint')}</small>
          {:else}
            <button class="btn" disabled={!selected.length} onclick={deleteSelection}><Trash2 size={14}/>{t('maps.zone.remove')}{selected.length > 1 ? ' (' + selected.length + ')' : ''}</button>
            <button class="btn" disabled={!editable.length} onclick={() => { selection = []; tactic('clearTemplates'); }}>{t('maps.tactics.clear')}</button>
            <select aria-label={t('maps.tactics.units')} value={data.tactics?.feet ? 'ft' : 'cells'}
              onchange={e => tactic({ settings: { feet: e.currentTarget.value === 'ft' } })}>
              <option value="cells">{t('maps.tactics.gridUnits')}</option>
              <option value="ft">{t('maps.tactics.feetUnits')}</option>
            </select>
            <label><input type="checkbox" checked={!!data.tactics?.share}
              onchange={e => tactic({ settings: { share: e.currentTarget.checked } })} />{t('maps.tactics.share')}</label>
            <small>{t(ui.tool === 'select' ? 'maps.tactics.selectHint' : ui.tool === 'drawTactic' && mode === 'erase' ? 'maps.tactics.eraseHint'
              : mode === 'square' || mode === 'rectangle' ? 'maps.tactics.boxHint' : 'maps.tactics.hint')}</small>
          {/if}
        {:else if ui.tab === 'weather'}
          <div class="seg">
            {#each WEATHER as kind}
              {@const Icon = icons[kind]}
              {@const enabled = kind === 'clear' ? !effects.length : effects.some(e => e.kind === kind)}
              <button class:active={enabled} aria-pressed={enabled} disabled={kind === 'vortex' && portals.length >= MAX_PORTALS}
                title={t(`maps.weather.${kind}`)} aria-label={t(`maps.weather.${kind}`)} onclick={() => {
                  if (kind === 'vortex' && portals.length) place('+');
                  else { placing = null; setWeather(kind); }
                }}>
                <Icon size={16} />
              </button>
            {/each}
          </div>
          <button class="btn" class:on={placing === '+'} disabled={portals.length >= MAX_PORTALS}
            onclick={() => place('+')}><Plus size={14} /> {t(placing === '+' ? 'maps.weather.pick' : 'maps.weather.add')}</button>
          <button class="btn" class:on={masking} aria-pressed={masking}
            onclick={() => ui.tool = masking ? 'pan' : 'hideRect'}><House size={14} /> {t('maps.mask.label')}</button>
          <button class="btn" class:on={localEffects} aria-pressed={localEffects}
            onclick={() => { placing = null; ui.tool = localEffects ? 'pan' : 'drawTactic'; }}>
            <Flame size={14} /> {t('maps.zone.title')}{zones.length ? ' (' + zones.length + ')' : ''}
          </button>
          {#if localEffects}
            <div class="effect-row zones">
              <select aria-label={t('maps.zone.title')} bind:value={zoneMode}>
                {#each zoneModes as kind}
                  <option value={kind}>{t(`maps.tactics.${kind}`)}</option>
                {/each}
              </select>
              {#if zoneMode !== 'erase'}
                <div class="seg">
                  <button class:active={zoneShape === 'circle'} onclick={() => zoneShape = 'circle'}>{t('maps.tactics.circle')}</button>
                  <button class:active={zoneShape === 'square'} onclick={() => zoneShape = 'square'}>{t('maps.zone.square')}</button>
                  <button class:active={zoneShape === 'rectangle'} onclick={() => zoneShape = 'rectangle'}>{t('maps.zone.rectangle')}</button>
                </div>
                {#if zoneShape !== 'circle'}
                  <label class="opt">{t(zoneShape === 'rectangle' ? 'maps.zone.width' : 'maps.zone.side')}
                    <input type="number" min="1" max={Math.floor(data.grid.cells)} step="1" value={sideCells}
                      onchange={e => { side = Math.round(e.currentTarget.valueAsNumber || 1); e.currentTarget.value = String(sideCells); }} />
                  </label>
                  {#if zoneShape === 'rectangle'}
                    <label class="opt">{t('maps.zone.height')}
                      <input type="number" min="1" step="1" value={heightCells}
                        onchange={e => { height = Math.round(e.currentTarget.valueAsNumber || 1); e.currentTarget.value = String(heightCells); }} />
                    </label>
                  {/if}
                  <span class="note">{t('maps.zone.clickSize', { width: sideCells, height: heightCells })}</span>
                {/if}
                {#if zoneMode === 'poison'}
                  <button class="btn" onclick={() => cloudTint = POISON_COLOR}>{t('maps.tactics.venom')}</button>
                  <button class="btn" onclick={() => cloudTint = '#000000'}>{t('maps.tactics.darkness')}</button>
                  <input type="color" aria-label={t('maps.tactics.cloudColor')} bind:value={cloudTint} />
                {/if}
              {/if}
              {#if zoneMode === 'poison'}
                <button class="btn" disabled={selectedZone?.kind !== 'poison'} onclick={() => selectedZone && tactic({ recolorCloud: selectedZone.id, color: cloudTint })}>{t('maps.zone.tint')}</button>
              {/if}
              <button class="btn" disabled={!selectedZone} onclick={deleteZone}><Trash2 size={14}/>{t('maps.zone.remove')}</button>
              <span class="note">{t(zoneMode === 'erase' ? 'maps.tactics.eraseHint' : zoneShape !== 'circle' ? 'maps.zone.place' : 'maps.zone.drag')}
                {#if zoneMode !== 'erase'}{t('maps.zone.move')}{/if}
              </span>
            </div>
          {:else if masking}
            <div class="effect-row">
              <div class="seg">
                {#each maskTools as tool}
                  <button class:active={ui.tool === tool.id} title={t(`maps.mask.${tool.id}`)}
                    aria-label={t(`maps.mask.${tool.id}`)} onclick={() => ui.tool = tool.id}><tool.icon size={15} /></button>
                {/each}
              </div>
              {#if ui.tool === 'hide' || ui.tool === 'reveal'}
                <label class="opt">{t('maps.brushShort')}<span class="slider"><Slider value={ui.brush} min={8} max={160} step={1} oninput={v => ui.brush = v} /></span></label>
              {/if}
              <button class="btn" disabled={!data.effectMask?.length} onclick={() => { if (confirm(t('maps.mask.confirm'))) maskOp('clear'); }}>{t('maps.mask.clear')}</button>
              <span class="note">{t('maps.mask.hint')}</span>
            </div>
          {:else}
            <span class="note">{t('maps.weather.combine')}</span>
          {/if}
          {#each effects as effect (effect.kind === 'vortex' ? 'vortex-' + portalKey(effect) : effect.kind)}
            {@const id = effect.kind === 'vortex' ? portalKey(effect) : undefined}
            <div class="effect-row">
              <strong>{t(`maps.weather.${effect.kind}`)}{id ? ' ' + (portals.indexOf(effect) + 1) : ''}</strong>
              <label class="opt">
                <span>{t('maps.weather.strength')}</span>
                <span class="slider"><Slider value={effect.strength} min={0.05} max={1} step={0.05}
                  oninput={strength => setWeather(effect.kind, { strength }, id)} /></span>
              </label>
              {#if effect.kind === 'vortex'}
                <button class="btn" class:on={placing === id} aria-pressed={placing === id} onclick={() => place(portalKey(effect))}>
                  <Crosshair size={14} /> {t(placing === id ? 'maps.weather.pick' : 'maps.weather.place')}
                </button>
                <label class="opt color">
                  {t('maps.weather.color')}
                  <input type="color" value={effect.color ?? '#7b80ff'}
                    oninput={e => setWeather('vortex', { color: e.currentTarget.value }, id)} />
                </label>
                <button class="icon-btn" title={t('maps.weather.resetColor')} aria-label={t('maps.weather.resetColor')}
                  disabled={!effect.color} onclick={() => setWeather('vortex', { color: '' }, id)}>
                  <RotateCcw size={14} />
                </button>
              {:else}
                <label class="opt" title={t('maps.weather.windHint')}>
                  <span>{t('maps.weather.wind')}</span>
                  <span class="slider"><Slider value={effect.wind} min={-1} max={1} step={0.1}
                    oninput={wind => setWeather(effect.kind, { wind })} /></span>
                </label>
              {/if}
              {#if effect.kind !== 'mist' && effect.kind !== 'fireflies'}
                <label class="opt"><input type="checkbox" checked={!!effect.sound}
                  onchange={e => setWeather(effect.kind, { sound: e.currentTarget.checked }, id)} />{t('maps.weather.sound')}</label>
              {/if}
              {#if id}
                <button class="icon-btn" title={t('maps.weather.remove')} aria-label={t('maps.weather.remove')}
                  onclick={() => setWeather('vortex', undefined, id)}><Trash2 size={14} /></button>
              {/if}
            </div>
          {/each}
        {:else if ui.tab === 'fog'}
          {#if ui.tool === 'reveal' || ui.tool === 'hide'}
            <label class="opt" title={t('maps.brush')}><span>{t('maps.brushShort')}</span><span class="slider"><Slider value={ui.brush} min={8} max={160} step={1} oninput={(v) => (ui.brush = v)} /></span></label>
          {/if}
          <div class="sep"></div>
          <button class="btn" onclick={() => resetFog('revealed')}>{t('maps.revealAll')}</button>
          <button class="btn" onclick={() => resetFog('hidden')}>{t('maps.hideAllBtn')}</button>
        {:else if ui.tab === 'covers'}
          <div class="sep"></div>
          <button class="btn" onclick={() => dispatch('maps', 'liftCover', { path, lifted: true })}>{t('maps.liftAll')}</button>
          <button class="btn" onclick={() => dispatch('maps', 'liftCover', { path, lifted: false })}>{t('maps.lowerAll')}</button>
          <span class="faint note">{t('maps.coversHint')}</span>
        {:else if ui.tab === 'view'}
          <div class="sep"></div>
          <button class="btn" title={t('maps.wholeMapHint')} onclick={() => { ui.follow = false; dispatch('maps', 'setView', { path, view: FULL_VIEW }); }}>
            <Maximize size={14} /> {t('maps.wholeMap')}
          </button>
          <button class="btn" class:on={ui.follow} aria-pressed={ui.follow} title={t('maps.likeMineHint')} onclick={toggleFollow}>
            <ScanEye size={14} /> {t('maps.likeMine')}
          </button>
          {#if ui.follow}<span class="faint note">{t('maps.followOn')}</span>{/if}
        {:else if ui.tab === 'grid'}
          <div class="seg">
            <button class:active={!data.grid.on} title={t('maps.gridOff')} onclick={() => setShape(null)}><Grid2x2X size={15} /></button>
            <button class:active={data.grid.on && shapeOf(data.grid) === 'square'} title={t('maps.shape.square')} onclick={() => setShape('square')}><Grid3x3 size={15} /></button>
            <button class:active={data.grid.on && shapeOf(data.grid) === 'hex-pointy'} title={t('maps.shape.hex-pointy')} onclick={() => setShape('hex-pointy')}><Hexagon size={15} /></button>
            <button class:active={data.grid.on && shapeOf(data.grid) === 'hex-flat'} title={t('maps.shape.hex-flat')} onclick={() => setShape('hex-flat')}><span class="flat"><Hexagon size={15} /></span></button>
          </div>
          {#if data.grid.on}
            <div class="sep"></div>
            <label class="opt" title={t('maps.cellsHint')}>
              <span>{t('maps.cells')}</span>
              <span class="slider wide"><Slider value={data.grid.cells} min={5} max={100} step={0.5} onchange={(v) => dispatch('maps', 'setGrid', { path, grid: { cells: v } })} /></span>
              <input
                type="number"
                min="2"
                max="200"
                step="0.1"
                value={data.grid.cells}
                onchange={(e) => {
                  const v = Number(e.currentTarget.value);
                  if (v > 0) dispatch('maps', 'setGrid', { path, grid: { cells: v } });
                }}
              />
            </label>
            <div class="sep"></div>
            <label class="opt" title={t('maps.gridWidth')}>
              <span>{t('maps.gridWidthShort')}</span>
              <span class="slider"><Slider value={data.grid.width ?? GRID_STYLE.width} min={0.5} max={8} step={0.5} onchange={(v) => dispatch('maps', 'setGrid', { path, grid: { width: v } })} /></span>
            </label>
            <label class="opt" title={t('maps.gridAlpha')}>
              <span>{t('maps.gridAlphaShort')}</span>
              <span class="slider"><Slider value={data.grid.alpha ?? GRID_STYLE.alpha} min={0.05} max={1} step={0.05} onchange={(v) => dispatch('maps', 'setGrid', { path, grid: { alpha: v } })} /></span>
            </label>
            <label class="opt color" title={t('maps.gridColor')}>
              <input type="color" value={data.grid.color ?? GRID_STYLE.color} onchange={(e) => dispatch('maps', 'setGrid', { path, grid: { color: e.currentTarget.value } })} />
            </label>
          {/if}
        {:else if ui.tab === 'tokens'}
          <div class="sep"></div>
          <button class="btn" disabled={!missing} title={t('maps.fromFightHint')} onclick={addFight}>
            <Swords size={14} /> {t('maps.fromFight')}{missing ? ` (${missing})` : ''}
          </button>
          <button class="btn" title={t('maps.partyHint')} onclick={partyClick}><Shield size={14} /> {t('maps.party')}</button>
          {#if partyStatus}<span class="faint note">{partyStatus}</span>{/if}
          <div class="sep"></div>
          <label class="opt" title={t('maps.scaleHint')}>
            <span>{t('maps.size')}</span>
            <span class="slider">
              <Slider value={shownScale} min={0.25} max={4} step={0.05} oninput={(v) => (ui.tokenScale = v)} onchange={(v) => dispatch('maps', 'setTokenScale', { path, value: v }).then(() => (ui.tokenScale = null))} />
            </span>
            <span class="faint pct">{Math.round(shownScale * 100)}%</span>
          </label>
          <div class="sep"></div>
          <button class="btn" class:on={ui.tokenList} aria-pressed={ui.tokenList} title={t('maps.tokensHint')} onclick={() => (ui.tokenList = !ui.tokenList)}>
            <List size={14} /> {t('maps.list')}
          </button>
          <label class="opt"><input type="checkbox" checked={!!data.tactics?.instant}
            onchange={e => tactic({ settings: { instant: e.currentTarget.checked } })} />{t('maps.tactics.instant')}</label>
        {:else if ui.tab === 'pins'}
          <button class="btn manual" class:on={ui.tool === 'trigger'} aria-pressed={ui.tool === 'trigger'}
            title={t('maps.tool.trigger')} onclick={() => {
              ui.tool = ui.tool === 'trigger' ? 'pin' : 'trigger';
              ui.pinList = false;
              ui.pin = null;
            }}><Zap size={14} /> {t('maps.manualMode')}</button>
          <div class="sep"></div>
          {#if ui.tool === 'trigger'}
            {#if createdPin && ready(createdPin)}
              <span class="note">{t('maps.passage.done')}</span>
            {:else}
              <span class="note">{t('maps.tool.trigger')}</span>
            {/if}
          {:else}
          <button
            class="btn"
            title={ui.pinShown ? t('maps.newPinsShownHint') : t('maps.newPinsHiddenHint')}
            onclick={() => (ui.pinShown = !ui.pinShown)}
          >
            {#if ui.pinShown}<Eye size={14} /> {t('maps.newToPlayers')}{:else}<EyeOff size={14} /> {t('maps.newOnlyMe')}{/if}
          </button>
          {/if}
          <div class="sep"></div>
          <button class="btn" class:on={ui.pinList} aria-pressed={ui.pinList} title={t('maps.pinsHint')} onclick={() => (ui.pinList = !ui.pinList)}>
            <List size={14} /> {t('maps.list')}
          </button>
        {/if}
      </div>
      {#if warning && (playing || lighting || ui.tab === 'tokens' || ui.tab === 'fog')}
        <div class="notice" role="status">
          <EyeOff size={14}/>{t(`maps.play.warn.${warning}`)}
          {#if warning === 'fog'}
            {#if ui.tab !== 'fog'}<button class="btn" onclick={() => openTab('fog')}>{t('maps.play.editFog')}</button>{/if}
          {:else}
            <button class="btn" title={t('maps.tokenSettingsHint')} onclick={tokenSettings}>{t('maps.tab.tokens')}</button>
            {#if !lighting}<button class="btn" onclick={() => openTab('lighting')}>{t('maps.tab.lighting')}</button>{/if}
          {/if}
        </div>
      {/if}
      {/if}
    </header>

    <div class="stage">
      {#key path}
        {#if isVideo(path)}
          <MapVideo {path} clock={shown ? ms.video : undefined} ready={i => (img = i)} failed={() => (failed = true)} />
        {/if}
        {#if img && (animatedZones.length || effects.some(e => e.strength > 0))}
          <WeatherLayer image={img.el} {effects} {mask} features={animatedZones} bind:base={weatherBase} />
        {/if}
      {/key}
      <canvas
        style:visibility={img && !failed ? 'visible' : 'hidden'}
        bind:this={canvas}
        style:cursor
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={cancelPointer}
        onpointerleave={leave}
        onwheel={wheel}
        oncontextmenu={(e) => (ui.tool === 'cover' || localEffects || tactical) && e.preventDefault()}
      ></canvas>
      {#if img && !failed && outline}
        <svg class="selection-outline" aria-hidden="true">
          <path d={outline} stroke="#171324" stroke-width="2.5" />
          <path d={outline} class="marching" stroke="#fff" stroke-width="1.75" stroke-dasharray="6 5" />
        </svg>
      {/if}
      {#if !img || failed}<div class="loading faint">{t(failed ? 'maps.failed' : 'maps.loading')}</div>{/if}
      {#if teleportError}<button class="btn trigger-error" onclick={() => (teleportError = false)}>{t('maps.teleportFailed')} ×</button>{/if}
      {#if triggerError}<button class="btn trigger-error" onclick={() => (triggerError = false)}>{t('maps.triggerError')} ×</button>{/if}
      {#if ui.tab === 'tokens' && ui.tokenList}
        <TokenPanel {path} {tokens} {data} onaddcard={addCard} />
      {:else if ui.tab === 'pins' && (pin || ui.pinList)}
        <PinPanel onfire={manual} {firing} {known} aspect={img ? img.h / img.w : 0} {path} {pins} {pin} bind:focusTitle onpick={centerOn} onremove={removePin} />
      {/if}
    </div>
  {:else}
    <div class="empty faint">
      <p>{t('maps.none')}</p>
      <p>
        {t('maps.putPictures')} <RoleFolderNames role="maps" /> {t('maps.inAdventureAny')}
      </p>
    </div>
  {/if}
</div>

<style>
  .trigger-error {
    position: absolute;
    bottom: 12px;
    left: 12px;
    background: var(--bg-primary);
  }
  .editor {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .toolbar {
    border-bottom: 1px solid var(--border);
  }
  .spacer { flex: 1; }
  .map-name { font-size: 13px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 32%; }
  .map-status { font-size: 12px; color: var(--text-muted); }
  .map-status.live { color: var(--text-normal); }
  .map-status.live::before { content: ''; display: inline-block; background: #49b98b; margin-right: 5px; width: 7px; height: 7px; border-radius: 50%; }
  .notice, .light-row { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; font-size: 12px; }
  .light-row { flex-basis: 100%; }
  .notice { padding: 5px 12px; background: var(--accent-soft); }
  .options .route { max-width: 100%; overflow-wrap: anywhere; white-space: normal; }
  .tabs-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 6px 12px 0;
  }
  .tabs {
    display: flex;
    padding: 0 6px;
    gap: 2px;
    min-width: 0;
    flex-wrap: wrap;
  }
  .tabs button {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px 7px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--text-muted);
    font: inherit;
    font-size: 13px;
    white-space: nowrap;
    cursor: pointer;
  }
  .tabs button:hover {
    color: var(--text-normal);
  }
  .tabs button.active {
    border-bottom-color: var(--accent);
    color: var(--text-normal);
  }
  .count {
    color: var(--text-faint);
    font-size: 11px;
  }
  .show {
    margin-bottom: 2px;
  }
  /* Wrap controls instead of clipping the last actions on narrow displays. */
  .options {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    max-height: 32vh;
    overflow-y: auto;
    gap: 6px;
    min-height: 40px;
    padding: 6px 12px;
    border-top: 1px solid var(--border);
    background: var(--bg-secondary);
  }
  .options select { max-width: 100%; }
  .options.passage { flex-wrap: wrap; font-size: 13px; gap: 8px 14px; }
  .passage label { display: flex; gap: 4px; align-items: center; }
  .passage select { max-width: min(320px, 100%); }
  .passage strong { color: var(--text-normal); }
  .tactical label { display: flex; align-items: center; gap: 4px; font-size: 12px; }
  .zones input[type=number], .tactical input[type=number] { width: 56px; }
  .tactical small { flex: 0 0 100%; color: var(--text-muted); }

  .effect-row { display: flex; flex: 0 0 100%; align-items: center; flex-wrap: wrap; gap: 6px 12px; }
  .effect-row strong { width: 130px; font-size: 12px; }
  .weather .slider { width: 90px; }
  .sep {
    width: 1px;
    height: 20px;
    margin: 0 4px;
    background: var(--border);
  }
  .seg.labeled button { display: flex; align-items: center; gap: 4px; width: auto; padding: 0 8px; font-size: 12px; }
  .seg {
    max-width: 100%;
    display: flex;
    flex-wrap: wrap;
    padding: 2px;
    border: 1px solid var(--border);
    border-radius: var(--radius-s);
  }
  .seg button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 24px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .zones .seg button { width: auto; padding: 0 9px; font-size: 12px; }
  .seg button:hover {
    color: var(--text-normal);
  }
  .flat {
    display: grid;
    transform: rotate(90deg);
  }
  .seg button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .seg button.active {
    background: var(--accent);
    color: var(--on-accent);
  }
  .opt {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--text-muted);
    font-size: 12px;
    white-space: nowrap;
  }
  .opt .slider {
    flex: 0 1 90px;
    min-width: 36px;
  }
  .opt .slider.wide {
    flex-basis: 130px;
  }
  .options > .btn,
  .options > .seg {
    flex-shrink: 0;
  }
  .opt input[type='number'] {
    width: 56px;
    padding: 2px 4px;
  }
  .opt.color input {
    width: 28px;
    height: 24px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-s);
    background: none;
  }
  .pct {
    width: 36px;
    text-align: right;
  }
  .note {
    font-size: 12px;
  }
  .btn.on {
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 18%, transparent);
    color: var(--accent);
  }
  .history { background: var(--bg-secondary); }
  .history button { color: var(--text-normal); }
  .history button:enabled:hover { background: var(--accent-soft); }
  .history button:disabled { opacity: 0.55; }
  .selection-outline {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    fill: none;
    stroke-linejoin: round;
  }
  @media (prefers-reduced-motion: no-preference) {
    .marching { animation: march 0.55s linear infinite; }
  }
  @keyframes march {
    to { stroke-dashoffset: -11; }
  }
  .stage {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: #111;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
  }
  .loading {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
  }
  .empty {
    max-width: 460px;
    margin: 60px auto;
    text-align: center;
  }
</style>
