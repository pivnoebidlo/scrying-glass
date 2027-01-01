<script lang="ts">
  import type { NotePaper } from '../../../shared/notes';
  import { rng } from './marks';

  // Coordinates match NotePaper's 1000-unit sheet. Keep ornaments in the text margins.
  let { paper, height: h, seed, uid }: { paper: NotePaper; height: number; seed: number; uid: string } = $props();
  const corners = $derived(['', 'translate(1000 0) scale(-1 1)', `translate(0 ${h}) scale(1 -1)`, `translate(1000 ${h}) scale(-1 -1)`]);
  const boards = $derived(Math.round(h / 215));
  const grain = $derived.by(() => {
    const random = rng(seed);
    return Array.from({ length: boards }, () => Array.from({ length: 19 }, () => {
      const x = Math.round(random() * 1220 - 220);
      const y = Math.round(random() * h / boards);
      const bend = Math.round(random() * 24 - 12);
      return `M${x} ${y} q80 ${bend} 180 0 t220 0`;
    }).join(' '));
  });
  const stars = $derived.by(() => {
    const random = rng(seed);
    return Array.from({ length: 155 }, () => ({ x: random() * 1000, y: random() * h, r: 0.6 + random() * 1.8 }));
  });
</script>

{#if paper === 'telegram'}
  {#each [45,h-45] as y}
    <path d="M56 {y}H944" stroke="#384c4e" stroke-width="24" stroke-dasharray="34 17" />
    <path d="M56 {y}H944" stroke="#f3e7c1" stroke-width="7" />
  {/each}
  {#each [28,972] as x}
    <path d="M{x} 20V{h-20}" stroke="#524535" stroke-width="21" stroke-dasharray="1 40" stroke-linecap="round" />
    <path d="M{x < 500 ? 65 : 935} 63V{h-63}" stroke="#81674e" stroke-dasharray="6 6" stroke-width="2"/>
  {/each}
  <path d="M100 217H900 M100 224H900" stroke="#936041" stroke-width="2"/>
{:else if paper === 'dossier'}
  <path d="M0 0H1000V{h}H0Z" fill="#a88251"/>
  <rect x="61" y="46" width="912" height={h-78} fill="#47331e" opacity=".58"/>
  <rect x="57" y="38" width="910" height={h-82} fill="#f3ecd5"/>
  <path d="M89 67H937V{h-73}H89Z" stroke="#594d37" stroke-width="2" fill="none"/>
  <path d="M100 205 H926" stroke="#973928" stroke-width="4"/>
  <path d="M0 75H39V245H0Z" fill="#8f3023"/>
  {#each [h*.34,h*.68] as y}
    <circle cx="30" cy={y} r="17" stroke="#d8ba7c" stroke-width="7" fill="#26262b"/>
  {/each}
  <g transform="translate(130 6) rotate(13)">
    <path d="M9 49V126C9 157 48 157 48 128V21Q26 -7 0 21V36M22 40V119" fill="none" stroke="#625841" stroke-width="10" stroke-linecap="round"/>
    <path d="M6 48V126C6 154 45 154 45 128V21Q24 -7 0 21V36M19 40V119" fill="none" stroke="#bebfba" stroke-width="5"/>
  </g>
{:else if paper === 'stone'}
  <path d="M0 0H1000L955 45H45V{h-45}L0 {h}Z" fill="#e1dfc2" opacity=".24"/>
  <path d="M1000 0V{h}H0L45 {h-45}H955V45Z" fill="#080d11" opacity=".52"/>
  <rect x="59" y="59" width="882" height={h-118} stroke="#c39758" stroke-width="7" fill="none"/>
  {#each corners as transform}
    <g {transform}>
      <path d="M53 210V124L124 53H210M86 20L47 63 84 125 64 165 118 198 88 189 108 235" fill="none" stroke="#20201f" stroke-width="5"/>
      <path d="M59 17L101 59 59 101 17 59Z" fill="#262a31" stroke="#ddad6a" stroke-width="5"/>
      <path d="M59 35L73 59 59 83 45 59Z" fill="#ffda91"/>
    </g>
  {/each}
{:else if paper === 'chalk'}
  <rect width="1000" height={h} fill="none" stroke="#382013" stroke-width="85" />
  <rect x="17" y="17" width="966" height={h-34} fill="none" stroke="#955832" stroke-width="32" />
  {#each [6, 12, 26, 34, 39] as d}
    <rect x={d} y={d} width={1000-2*d} height={h-2*d} fill="none" stroke={d%3 ? '#311909' : '#ffc584'} opacity=".55" stroke-width="2" />
  {/each}
  {#each corners as transform}
    <g {transform} fill="none">
      <path d="M0 0L42 42" stroke="#331b0e" stroke-width="3" />
      <path d="M61 218 Q56 106 64 63 Q130 57 285 64 M81 135 Q83 83 135 81" stroke="#fef9dd" opacity=".8" stroke-width="3" />
      <path d="M71 72 Q99 64 91 89 Q68 97 71 72" fill="#fef9dd" />
    </g>
  {/each}
  <g transform="translate(685 {h-62}) rotate(-2)">
    <rect width="116" height="19" rx="4" fill="#f3edda" />
    <rect x="127" width="63" height="19" rx="4" fill="#efb68e" />
  </g>
{:else if paper === 'wood'}
  <defs>
    <radialGradient id="{uid}-nail" cx=".35" cy=".25">
      <stop stop-color="#ffe4ba" /><stop offset="1" stop-color="#433429" />
    </radialGradient>
  </defs>
  {#each Array(boards) as _, i}
    <g transform="translate(0 {i*h/boards})">
      <rect width="1000" height={h/boards} fill={i%2 ? '#fdb365' : '#351302'} opacity=".1" />
      <path d="M0 6 H1000" stroke="#f9c68a" stroke-width="4" opacity=".7" />
      <path d="M0 2 L145 3 237 0 655 2 811 0 1000 1" stroke="#341705" stroke-width="4" opacity=".8" />
      <path d={grain[i]} fill="none" stroke="#351201" opacity=".22" stroke-width="1.8" />
      {#each [48,952] as x}
        <g transform="translate({x} {h/boards/2})">
          <ellipse rx="23" ry="15" fill="#371503" opacity=".38" />
          <circle r="13" stroke="#391807" stroke-width="4" fill="url(#{uid}-nail)" />
        </g>
      {/each}
      <g transform="translate({i%2 ? 865 : 125} {h/boards*.76})" fill="#461c09" opacity=".44">
        <ellipse rx="21" ry="6" />
        <path d="M-145 0 Q-65 4 -30 -10 T43 -6 T225 1 M-180 4 Q-65 0 -32 10 T47 7 T207 5" fill="none" stroke="#532208" stroke-width="3" />
      </g>
    </g>
  {/each}
{:else if paper === 'grid'}
  <defs>
    <pattern id="{uid}-grid" width="36" height="36" patternUnits="userSpaceOnUse">
      <path d="M0 36V0H36" fill="none" stroke="#5986b9" stroke-width="2.5" opacity=".54" />
    </pattern>
  </defs>
  <rect width="1000" height={h} fill="url(#{uid}-grid)" />
  <path d="M84 0V{h}" stroke="#c95961" stroke-width="3" opacity=".75" />
  {#each Array(Math.floor(h/90)) as _, i}
    <g transform="translate(39 {h%90/2+45+i*90})">
      <circle r="15" fill="#29292c" stroke="#fffcf0" stroke-width="4" />
      <path d="M-41 9 Q-5 -14 0 0" fill="none" stroke="#3b3d42" stroke-width="11" stroke-linecap="round" />
      <path d="M-41 6 Q-5 -16 0 -3" fill="none" stroke="#cacecf" stroke-width="4" />
    </g>
  {/each}
{:else if paper === 'gala'}
  <defs>
    <linearGradient id="{uid}-gold" x2="1" y2="1">
      <stop stop-color="#ad7226" /><stop offset=".3" stop-color="#ffe496" /><stop offset=".65" stop-color="#a76418" /><stop offset="1" stop-color="#f9cd72" />
    </linearGradient>
  </defs>
  <rect width="1000" height={h} fill="none" stroke="#64152b" stroke-width="86" />
  {#each [15,34,56,62] as d}
    <rect x={d} y={d} width={1000-2*d} height={h-2*d} fill="none" stroke="url(#{uid}-gold)" stroke-width={d===34 ? 6 : 3} />
  {/each}
  {#each corners as transform}
    <g {transform}>
      <path d="M15 155 Q105 123 155 15 H15Z" fill="#64152b" stroke="#e8b851" stroke-width="4" />
      <path d="M29 29 Q80 42 73 73 Q42 80 29 29 M34 104 Q29 69 60 83 Q49 87 34 104 M104 34 Q69 29 83 60 Q87 49 104 34" fill="url(#{uid}-gold)" />
      <path d="M385 25 H465 L500 8 V42 L465 25" fill="#ffdb83" stroke="#ffdb83" stroke-width="3" />
    </g>
  {/each}
{:else if paper === 'occult'}
  <g fill="#eacbff" opacity=".6">
    {#each stars as s}<circle cx={s.x} cy={s.y} r={s.r} />{/each}
  </g>
  <g transform="translate(500 {h/2})" fill="none" stroke="#d19aff" stroke-width="4" opacity=".16">
    <circle r="302" /><circle r="282" stroke-dasharray="3 12" stroke-width="17" />
    <circle r="251" /><circle r="106" />
    {#each [0,90,180,270] as angle}
      <path transform="rotate({angle})" d="M0 -251 178 178 -178 178Z" />
    {/each}
  </g>
  {#each corners as transform}
    <g {transform} stroke="#d2a965" fill="none" stroke-width="2.5">
      <path d="M30 {h/2+1} V88 L88 30 H365 L396 50 H500 M48 {h/2+1} V50 H336" />
      <circle cx="60" cy="60" r="34" fill="#211936" />
      <path d="M60 31 Q64 57 87 60 Q64 64 60 89 Q56 64 33 60 Q56 57 60 31 M429 31 A20 20 0 1 0 429 69 Q405 50 429 31" fill="#f5d490" />
      <circle cx="459" cy="50" r="6" fill="#f5d490" />
    </g>
  {/each}
  {#each [50,h-50] as cy}<circle cx="500" {cy} r="23" fill="#f5d490" />{/each}
{:else if paper === 'terminal'}
  <defs>
    <pattern id="{uid}-scan" patternUnits="userSpaceOnUse" width="8" height="8">
      <rect width="8" height="3" fill="#30ffca" opacity=".085" />
    </pattern>
  </defs>
  <rect width="1000" height={h} fill="url(#{uid}-scan)" />
  {#each corners as transform}
    <g {transform} stroke="#52ffd4" fill="none">
      <path d="M32 {h/2+1} V100 L100 32 H301 L324 55 H500" stroke-width="2" opacity=".55" />
      <path d="M32 177 V100 L100 32 H241" stroke-width="8" />
      <path d="M60 180 V114 L114 60 H185" stroke-width="4" stroke-dasharray="6 8" />
      <path d="M362 32 H462" stroke-width="16" stroke-dasharray="14 6" transform="skewX(-25)" />
    </g>
  {/each}
  <path d="M54 {h/2-36}v72 M946 {h/2-36}v72" stroke="#52ffd4" stroke-width="10" />
{/if}
