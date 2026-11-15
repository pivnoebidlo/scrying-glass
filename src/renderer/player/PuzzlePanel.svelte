<script lang="ts">
  import { cellAt, layout, mosaicStatus, pathStatus, SIGN_COLOR, SIGNS, SIGN_GLYPH } from '../../shared/riddles';
  import type { MosaicGrid, Play } from '../../shared/riddles';

  interface Props {
    grid: MosaicGrid;
    play: Play;
    // Called when the player taps a cell.
    onTap: (cell: number) => void;
  }
  const { grid, play, onTap }: Props = $props();

  const SIZE = 320;

  const { x, y, cell, aspect } = $derived(layout(grid));

  // Fraction-to-pixel helpers (the SVG viewBox is 0 0 1 aspect — we keep the aspect ratio by using a viewBox).
  const px = (fx: number) => fx * SIZE;
  const py = (fy: number) => fy * SIZE;

  function handleClick(e: MouseEvent | TouchEvent) {
    const el = e.currentTarget as SVGElement;
    const r = el.getBoundingClientRect();
    const pt = 'touches' in e ? e.touches[0]! : e;
    const fx = (pt.clientX - r.left) / r.width;
    const fy = (pt.clientY - r.top) / r.height;
    const i = cellAt(grid, fx, fy / aspect);
    if (i >= 0) onTap(i);
  }

  const placed = $derived(play.placed ?? {});
  const steps = $derived(play.steps ?? []);
  const cells = $derived(play.cells ?? grid.cells);

  function cellFill(i: number): string {
    if (grid.kind === 'switches') return cells[i] ? '#f2c41b' : '#2b3a55';
    return '#e9dcc0';
  }

  function cellSign(i: number): number {
    if (grid.kind === 'mosaic') return placed[i] ?? -1;
    return grid.cells[i]!;
  }

  const pathColor = $derived.by(() => {
    if (!steps.length) return '#5d4037';
    const seq = grid.sequence ?? [];
    return steps.some((i, k) => grid.cells[i] !== seq[k % seq.length]) ? '#c62828' : '#5d4037';
  });

  const mosStatus = $derived(grid.kind === 'mosaic' ? mosaicStatus(grid, placed) : null);
  const pthStatus = $derived(grid.kind === 'path' ? pathStatus(grid, steps) : null);
  const swSolved = $derived(grid.kind === 'switches' ? cells.every((v) => v === 1) : false);

  // The status banner text — keep it short for a phone.
  const banner = $derived.by((): string => {
    if (grid.kind === 'switches') return swSolved ? '✓' : '';
    if (grid.kind === 'mosaic') return mosStatus === 'solved' ? '✓' : mosStatus === 'wrong' ? '✗' : '';
    return pthStatus === 'done' ? '✓' : pthStatus === 'wrong' ? '✗' : '';
  });
  const bannerGood = $derived(banner === '✓');

  // The loose tiles to pick from (mosaic only): those not yet placed.
  const leftTiles = $derived.by((): number[] => {
    if (grid.kind !== 'mosaic' || !grid.loose) return [];
    const left = [...grid.loose];
    for (const v of Object.values(placed)) {
      const k = left.indexOf(v);
      if (k >= 0) left.splice(k, 1);
    }
    return left;
  });

  // Height of the SVG viewBox.
  const viewH = $derived.by(() => {
    if (grid.kind === 'mosaic') return aspect * (1 + 1.6 * cell * grid.h);
    if (grid.kind === 'path') return aspect * (1 + (1.6 + 1.2) * cell * grid.h);
    return aspect;
  });
</script>

<div class="puzzle-panel">
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_noninteractive_element_interactions -->
  <svg
    class="board"
    viewBox="0 0 1 {viewH}"
    role="img"
    aria-label="puzzle"
    onclick={handleClick}
    ontouchend={(e) => { e.preventDefault(); handleClick(e); }}
    style:width="{SIZE}px"
    style:height="{SIZE * viewH}px"
  >
    <!-- Parchment background -->
    <rect x="0" y="0" width="1" height={viewH} fill="#f5ede0" />

    {#each grid.cells as v, i (i)}
      {@const cx = x + (i % grid.w + 0.5) * cell}
      {@const cy = y + (Math.floor(i / grid.w) + 0.5) * cell * aspect}
      {@const tx = x + (i % grid.w) * cell}
      {@const ty = y + Math.floor(i / grid.w) * cell * aspect}
      {@const pad = cell * 0.04}
      {@const r = cell * 0.3}
      {@const ry = r * aspect}

      {#if grid.kind === 'switches'}
        <!-- A slab: dark or light -->
        <rect
          x={tx + pad} y={ty + pad * aspect}
          width={cell - 2 * pad} height={(cell - 2 * pad) * aspect}
          fill={cellFill(i)}
          stroke="#6d4c41" stroke-width={cell * 0.03}
          rx={cell * 0.08}
        />
      {:else if v < 0}
        <!-- A hole (mosaic): empty or filled with a sign -->
        <rect
          x={tx + cell * 0.08} y={ty + cell * 0.08 * aspect}
          width={cell * 0.84} height={cell * 0.84 * aspect}
          fill={placed[i] !== undefined ? '#e9dcc0' : '#a07050'}
          stroke="#6d4c41" stroke-width={cell * 0.02}
          rx={cell * 0.06}
        />
        {#if placed[i] !== undefined}
          {@const s = placed[i]!}
          {@const color = SIGN_COLOR[s]!}
          {#if SIGNS[s] === 'circle'}
            <ellipse cx={cx} cy={cy} rx={r} ry={ry} fill={color} />
          {:else if SIGNS[s] === 'ring'}
            <ellipse cx={cx} cy={cy} rx={r} ry={ry} fill="none" stroke={color} stroke-width={cell * 0.07} />
          {:else if SIGNS[s] === 'square'}
            <rect x={cx - r} y={cy - ry} width={r * 2} height={ry * 2} fill={color} />
          {:else if SIGNS[s] === 'frame'}
            <rect x={cx - r} y={cy - ry} width={r * 2} height={ry * 2} fill="none" stroke={color} stroke-width={cell * 0.07} />
          {:else if SIGNS[s] === 'cross'}
            <line x1={cx - r} y1={cy - ry} x2={cx + r} y2={cy + ry} stroke={color} stroke-width={cell * 0.08} />
            <line x1={cx - r} y1={cy + ry} x2={cx + r} y2={cy - ry} stroke={color} stroke-width={cell * 0.08} />
          {:else}
            <polygon points="{cx},{cy - ry} {cx + r},{cy} {cx},{cy + ry} {cx - r},{cy}" fill={color} />
          {/if}
        {/if}
      {:else}
        <!-- A regular tile -->
        <rect
          x={tx + pad} y={ty + pad * aspect}
          width={cell - 2 * pad} height={(cell - 2 * pad) * aspect}
          fill="#e9dcc0" stroke="#6d4c41" stroke-width={cell * 0.03}
          rx={cell * 0.06}
        />
        {@const s = v}
        {@const color = SIGN_COLOR[s]!}
        {#if grid.kind === 'path' && steps.includes(i)}
          <!-- Stepped-on highlight -->
          <rect
            x={tx + cell * 0.1} y={ty + cell * 0.1 * aspect}
            width={cell * 0.8} height={cell * 0.8 * aspect}
            fill={pathColor} opacity="0.4"
            rx={cell * 0.06}
          />
        {/if}
        {#if SIGNS[s] === 'circle'}
          <ellipse cx={cx} cy={cy} rx={r} ry={ry} fill={color} />
        {:else if SIGNS[s] === 'ring'}
          <ellipse cx={cx} cy={cy} rx={r} ry={ry} fill="none" stroke={color} stroke-width={cell * 0.07} />
        {:else if SIGNS[s] === 'square'}
          <rect x={cx - r} y={cy - ry} width={r * 2} height={ry * 2} fill={color} />
        {:else if SIGNS[s] === 'frame'}
          <rect x={cx - r} y={cy - ry} width={r * 2} height={ry * 2} fill="none" stroke={color} stroke-width={cell * 0.07} />
        {:else if SIGNS[s] === 'cross'}
          <line x1={cx - r} y1={cy - ry} x2={cx + r} y2={cy + ry} stroke={color} stroke-width={cell * 0.08} />
          <line x1={cx - r} y1={cy + ry} x2={cx + r} y2={cy - ry} stroke={color} stroke-width={cell * 0.08} />
        {:else}
          <polygon points="{cx},{cy - ry} {cx + r},{cy} {cx},{cy + ry} {cx - r},{cy}" fill={color} />
        {/if}
      {/if}
    {/each}

    <!-- Path: sequence hint at the top -->
    {#if grid.kind === 'path' && grid.sequence}
      {@const seq = grid.sequence}
      {@const n = seq.length + 1}
      {@const s = cell * 0.72}
      {@const sx = (1 - s * (n * 1.5 - 0.5)) / 2}
      {@const sy = y - 1.3 * cell * aspect}
      {#each [...seq, seq[0]!] as sv, k (k)}
        {@const px2 = sx + k * s * 1.5}
        {@const faded = k === n - 1}
        <rect x={px2} y={sy} width={s} height={s * aspect} fill={faded ? '#d8cfbd' : '#e9dcc0'} stroke="#6d4c41" stroke-width={s * 0.03} rx={s * 0.06} />
        {@const sc = SIGN_COLOR[sv]!}
        {@const gcx = px2 + s / 2}
        {@const gcy = sy + (s / 2) * aspect}
        {@const gr = s * 0.26}
        {@const gry = gr * aspect}
        {#if SIGNS[sv] === 'circle'}<ellipse cx={gcx} cy={gcy} rx={gr} ry={gry} fill={sc} opacity={faded ? 0.3 : 1} />
        {:else if SIGNS[sv] === 'ring'}<ellipse cx={gcx} cy={gcy} rx={gr} ry={gry} fill="none" stroke={sc} stroke-width={s * 0.06} opacity={faded ? 0.3 : 1} />
        {:else if SIGNS[sv] === 'square'}<rect x={gcx - gr} y={gcy - gry} width={gr * 2} height={gry * 2} fill={sc} opacity={faded ? 0.3 : 1} />
        {:else if SIGNS[sv] === 'frame'}<rect x={gcx - gr} y={gcy - gry} width={gr * 2} height={gry * 2} fill="none" stroke={sc} stroke-width={s * 0.06} opacity={faded ? 0.3 : 1} />
        {:else if SIGNS[sv] === 'cross'}
          <line x1={gcx - gr} y1={gcy - gry} x2={gcx + gr} y2={gcy + gry} stroke={sc} stroke-width={s * 0.065} opacity={faded ? 0.3 : 1} />
          <line x1={gcx - gr} y1={gcy + gry} x2={gcx + gr} y2={gcy - gry} stroke={sc} stroke-width={s * 0.065} opacity={faded ? 0.3 : 1} />
        {:else}<polygon points="{gcx},{gcy - gry} {gcx + gr},{gcy} {gcx},{gcy + gry} {gcx - gr},{gcy}" fill={sc} opacity={faded ? 0.3 : 1} />{/if}
        {#if k < n - 1}
          <line x1={px2 + s * 1.05} y1={gcy} x2={px2 + s * 1.42} y2={gcy} stroke="#6d4c41" stroke-width={s * 0.04} marker-end="url(#arr)" />
        {/if}
      {/each}
      <defs><marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
        <path d="M0,0 L0,6 L6,3 z" fill="#6d4c41" />
      </marker></defs>
    {/if}

    <!-- Mosaic: loose tiles at the bottom -->
    {#if grid.kind === 'mosaic' && leftTiles.length}
      {@const s = Math.min(cell * 0.75, 0.86 / leftTiles.length)}
      {@const ly = y + (grid.h + 0.5) * cell * aspect}
      {@const lx = (1 - s * leftTiles.length) / 2}
      {#each leftTiles as lv, k (k)}
        {@const ltx = lx + k * s}
        {@const lcx = ltx + s / 2}
        {@const lcy = ly + (s / 2) * aspect}
        {@const lpad = s * 0.04}
        <rect x={ltx + lpad} y={ly + lpad * aspect} width={s - 2 * lpad} height={(s - 2 * lpad) * aspect} fill="#e9dcc0" stroke="#6d4c41" stroke-width={s * 0.03} rx={s * 0.06} />
        {@const ls = SIGN_COLOR[lv]!}
        {@const lr = s * 0.26}
        {@const lry = lr * aspect}
        {#if SIGNS[lv] === 'circle'}<ellipse cx={lcx} cy={lcy} rx={lr} ry={lry} fill={ls} />
        {:else if SIGNS[lv] === 'ring'}<ellipse cx={lcx} cy={lcy} rx={lr} ry={lry} fill="none" stroke={ls} stroke-width={s * 0.065} />
        {:else if SIGNS[lv] === 'square'}<rect x={lcx - lr} y={lcy - lry} width={lr * 2} height={lry * 2} fill={ls} />
        {:else if SIGNS[lv] === 'frame'}<rect x={lcx - lr} y={lcy - lry} width={lr * 2} height={lry * 2} fill="none" stroke={ls} stroke-width={s * 0.065} />
        {:else if SIGNS[lv] === 'cross'}
          <line x1={lcx - lr} y1={lcy - lry} x2={lcx + lr} y2={lcy + lry} stroke={ls} stroke-width={s * 0.07} />
          <line x1={lcx - lr} y1={lcy + lry} x2={lcx + lr} y2={lcy - lry} stroke={ls} stroke-width={s * 0.07} />
        {:else}<polygon points="{lcx},{lcy - lry} {lcx + lr},{lcy} {lcx},{lcy + lry} {lcx - lr},{lcy}" fill={ls} />{/if}
      {/each}
    {/if}
  </svg>

  {#if banner}
    <div class="banner" class:good={bannerGood}>{banner}</div>
  {/if}

  <!-- Glyph legend -->
  <div class="legend">
    {#each SIGN_GLYPH as g, i (i)}
      <span style:color={SIGN_COLOR[i]}>{g}</span>
    {/each}
  </div>
</div>

<style>
  .puzzle-panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 0;
  }
  .board {
    display: block;
    touch-action: none;
    cursor: pointer;
    border-radius: 8px;
    box-shadow: 0 2px 8px #0003;
  }
  .banner {
    font-size: 1.5rem;
    font-weight: 700;
    color: #c62828;
    letter-spacing: 0.05em;
  }
  .banner.good {
    color: #2e7d32;
  }
  .legend {
    display: flex;
    gap: 0.6em;
    font-size: 1.1rem;
    opacity: 0.7;
  }
</style>
