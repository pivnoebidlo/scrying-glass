<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import { newMark } from '../../../shared/notes';
  import { markDefs, marksSvg } from './marks';
  import type { SharedHandout } from '../../../modules/handouts/reveal';
  import NotePaper from './NotePaper.svelte';
  import { t } from '../i18n.svelte';

  let { item, submit, overflow = $bindable(false) }: {
    item: SharedHandout;
    submit?: (answer: string) => Promise<boolean>;
    overflow?: boolean;
  } = $props();
  const uid = 'wax' + Math.random().toString(36).slice(2);
  const seal = marksSvg([{ ...newMark('seal', .5, .545), size: .3, seed: 56, angle: -8, emblem: 'anchor', tint: 'redWax' }], uid, 626, '').top;
  let answer = $state('');
  let busy = $state(false);
  let failed = $state(false);
  async function reveal() {
    if (busy || !submit || item.open) return;
    busy = true;
    try { failed = !await submit(answer); }
    catch { failed = true; }
    finally { busy = false; }
  }
</script>

<div class="interactive">
  <div class="surface">
    {#if item.note}
      {#key item.open}
        <div class="page" class:heat={item.kind === 'heat' && item.open} class:flip={item.kind === 'flip' && item.open}
          in:fly={{ y: item.kind === 'seal' ? 45 : 0, duration: 540 }} out:fade={{ duration: 160 }}>
          <NotePaper note={item.note} shadow bind:overflow />
        </div>
      {/key}
    {:else}
      <div class="letter" out:fly={{ y: 120, duration: 460 }}>
        <svg viewBox="0 0 1000 626" aria-hidden="true">
          <defs>
            {@html markDefs(uid)}
            <linearGradient id="{uid}-paper" x2="0.24" y2="1">
              <stop stop-color="#f8e4b7"/><stop offset="1" stop-color="#b98045"/>
            </linearGradient>
            <filter id="{uid}-fiber"><feTurbulence baseFrequency=".41" numOctaves="3" seed="39"/></filter>
          </defs>
          <rect width="1000" height="626" fill="#be915b"/>
          <path d="M0 0L490 340 0 626ZM1000 0L510 340 1000 626Z" fill="#edd3a2"/>
          <path d="M0 626V606L466 255Q500 234 534 255L1000 606V626Z" fill="url(#{uid}-paper)" stroke="#916039" stroke-width="3"/>
          <path d="M0 12L456 384Q500 420 544 384L1000 12Z" fill="#5a2818" opacity=".4"/>
          <path d="M0 0L456 366Q500 402 544 366L1000 0Z" fill="url(#{uid}-paper)" stroke="#95662e" stroke-width="4"/>
          <path d="M30 0L463 350Q500 380 537 350L970 0" fill="none" stroke="#ffeec1" stroke-width="5"/>
          <rect width="1000" height="626" filter="url(#{uid}-fiber)" opacity=".34" style="mix-blend-mode:multiply" />
          <g class="wax">{@html seal}</g>
        </svg>
        {#if submit}<button class="tap" aria-label={t('handouts.seal')} onclick={reveal}></button>{/if}
      </div>
    {/if}
  </div>
  {#if submit && !item.open}
    <form onsubmit={(e) => { e.preventDefault(); void reveal(); }}>
      {#if item.kind === 'code'}
        <input bind:value={answer} oninput={() => failed = false} maxlength="48" autocomplete="off" placeholder={t('handouts.pass')} aria-label={t('handouts.pass')} />
      {/if}
      <button class="action" disabled={busy || (item.kind === 'code' && !answer.trim())}>{t(`handouts.${item.kind}`)}</button>
    </form>
    {#if failed}<small role="alert">{t('handouts.failed')}</small>{/if}
  {/if}
</div>

<style>
  .interactive { width:100%; height:100%; display:flex; flex-direction:column; gap:12px; }
  .surface { flex:1; position:relative; min-height:0; container-type:size; perspective:1000px; display:grid; place-items:center; }
  .page { position:absolute; inset:0; }
  .letter { position:relative; width:min(94cqw, 150cqh); filter:drop-shadow(0 10px 12px #0007); }
  svg { width:100%; display:block; }
  .wax { filter:drop-shadow(0 6px 6px #512611aa); }
  .tap { position:absolute; inset:30% 34% 20%; border:0; background:transparent; cursor:pointer; }
  form { display:flex; justify-content:center; gap:8px; }
  .action, input { font:600 16px system-ui; padding:12px; border-radius:9px; }
  .action { background:#ffdf9a; color:#39200e; border:none; cursor:pointer; }
  input { min-width:0; width:45%; background:#111821; color:white; border:1px solid #6d807e; }
  small { text-align:center; color:#ffb180; }
  @media (prefers-reduced-motion:no-preference) {
    .flip { animation:turn .56s ease-out; }
    .heat { animation:burn 1.1s ease-out; }
    @keyframes turn { from { transform:rotateY(-92deg); } }
    @keyframes burn { 0% { filter:sepia(1) brightness(.42); } 36% { filter:sepia(1) brightness(1.25) drop-shadow(0 0 16px #ff7b13); } }
  }
</style>
