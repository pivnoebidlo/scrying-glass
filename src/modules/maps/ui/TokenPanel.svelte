<!-- Жетоны карты: добавить участников текущего боя, размер, спрятать от игроков, убрать. Жетоны из боя берут
     имя, портрет, сторону и ранения из инициативы. -->
<script lang="ts">
  import Lead from '../../../renderer/lib/Lead.svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { Flame, Eye, EyeOff, Trash2, X } from '@lucide/svelte';
  import type { CardSummary } from '../../../shared/cards';
  import CardSearch from './CardSearch.svelte';
  import { dispatch } from '../../../renderer/lib/store.svelte';
  import { assetUrl, thumb } from '../../../shared/vault';
  import { sightRange, darkRange } from '../vision';
  import { defaultTorch, torchRadius } from '../tactics';
  import { RING, type TokenView } from '../tokens';
  import type { MapData } from '../types';
  import { ui } from './ui.svelte';

  let {
    path,
    tokens,
    data,
    onaddcard,
  }: {
    path: string;
    tokens: TokenView[];
    data: MapData;
    onaddcard: (c: CardSummary) => void;
  } = $props();

  // Размеры D&D: крошечный и маленький занимают клетку так же, как средний.
  const SIZES = [
    { v: 1 },
    { v: 2 },
    { v: 3 },
    { v: 4 },
  ];

  const update = (id: string, changes: Record<string, unknown>) => dispatch('maps', 'updateToken', { path, id, changes });

  function clear() {
    if (confirm(t('maps.clearTokensConfirm'))) {
      ui.token = null;
      dispatch('maps', 'removeToken', { path });
    }
  }
</script>

<div class="panel" role="presentation" onpointerdown={(e) => e.stopPropagation()}>
  <header>
    <div class="head">{t('maps.tokens')}</div>
    {#if tokens.length}<button class="icon-btn" title={t('maps.clearTokens')} onclick={clear}><Trash2 size={14} /></button>{/if}
    <button class="icon-btn" title={t('maps.close')} onclick={() => (ui.tokenList = false)}><X size={15} /></button>
  </header>

  <CardSearch placeholder={t('maps.addByCard')} onpick={onaddcard} />

  {#if tokens.length}
    <ul>
      {#each tokens as tok (tok.id)}
        {@const torch = tok.torch ?? defaultTorch}
        <li class:sel={ui.token === tok.id} class:down={tok.down}>
          <button class="item" onclick={() => (ui.token = ui.token === tok.id ? null : tok.id)}>
            <span class="av" style:--ring={RING[tok.side]}>
              {#if tok.portrait}<img src={thumb(assetUrl(tok.portrait), 32)} alt="" />{:else}{tok.name.slice(0, 1).toUpperCase()}{/if}
            </span>
            <span class="name" class:faint={tok.hidden}>{tok.name}</span>
          </button>
          <button class="icon-btn" class:lit={torch.lit} aria-pressed={torch.lit}
            title={t(torch.lit ? 'maps.torch.off' : 'maps.torch.on')}
            onclick={() => {
              ui.token = tok.id;
              update(tok.id, { torch: { ...torch, lit: !torch.lit } });
            }}><Flame size={15} /></button>
          <select value={tok.size} title={t('maps.size')} onchange={(e) => update(tok.id, { size: Number(e.currentTarget.value) })}>
            {#each SIZES as s (s.v)}<option value={s.v} title={t(`maps.size.${s.v as 1 | 2 | 3 | 4}`)}>{s.v}×{s.v}</option>{/each}
          </select>
          <button
            class="icon-btn"
            title={tok.hidden ? t('maps.tokenHidden') : t('maps.tokenHide')}
            onclick={() => update(tok.id, { hidden: !data.tokens.find((x) => x.id === tok.id)?.hidden })}
          >
            {#if tok.hidden}<EyeOff size={14} />{:else}<Eye size={14} />{/if}
          </button>
          <button class="icon-btn" title={t('maps.removeFromMap')} onclick={() => dispatch('maps', 'removeToken', { path, id: tok.id })}><X size={14} /></button>
          {#if ui.token === tok.id && tok.side === 'party'}
            <div class="vision">
              <strong>{t('maps.sight.title')}</strong>
              <label>{t('maps.sight.normal')}
                <input type="number" min="1" max="60" placeholder={String(sightRange(data.tactics?.range))}
                  value={tok.sightRange ?? ''}
                  onchange={e => update(tok.id, { sightRange: e.currentTarget.value ? sightRange(e.currentTarget.valueAsNumber) : null })} />
              </label>
              <label>{t('maps.sight.dark')}
                <input type="number" min="0" max="60" value={darkRange(tok.darkvision)}
                  onchange={e => update(tok.id, { darkvision: darkRange(e.currentTarget.valueAsNumber) })} />
              </label>
              <small>{t('maps.sight.inherit')}</small>
              {#if !data.tactics?.vision}
                <small>{t('maps.sight.enable')}</small>
              {/if}
            </div>
          {/if}
          {#if ui.token === tok.id && torch.lit}
            <div class="torch">
              <label>{t('maps.torch.radius')}
                <input type="number" min="1" max="60" value={torchRadius(torch.radius)}
                  onchange={e => update(tok.id, { torch: { ...torch, radius: torchRadius(e.currentTarget.valueAsNumber) } })} />
              </label>
              <input type="color" aria-label={t('maps.torch.color')} value={torch.color}
                onchange={e => update(tok.id, { torch: { ...torch, color: e.currentTarget.value } })} />
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="faint hint"><Lead text={t('maps.tokensHelp')} /></p>
  {:else}
    <p class="faint hint">{t('maps.noTokens')}</p>
  {/if}
</div>

<style>
  .panel {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 290px;
    padding: 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-m);
    background: var(--bg-primary);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.4);
  }
  header {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .head {
    flex: 1;
    font-weight: 600;
  }
  ul {
    max-height: 45vh;
    overflow: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .lit { color: #ff9a37; background: var(--bg-secondary); }
  .torch, .torch label { display: flex; align-items: center; gap: 6px; font-size: 12px; }
  .torch { flex: 0 0 100%; justify-content: space-between; padding: 3px 6px 6px; }
  .vision { display: grid; flex: 0 0 100%; gap: 5px; padding: 6px; font-size: 12px; }
  .vision label { display: flex; align-items: center; justify-content: space-between; }
  .vision small { font-size: 11px; color: var(--text-muted); }
  .vision input, .torch input[type=number] { width: 52px; }
  .torch input[type=color] { width: 34px; height: 24px; padding: 1px; }
  li {
    flex-wrap: wrap;
    display: flex;
    align-items: center;
    gap: 2px;
    border-radius: var(--radius-s);
  }
  li.sel {
    background: var(--accent-soft);
  }
  li.down {
    opacity: 0.55;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    border: 0;
    background: none;
    color: var(--text-normal);
    text-align: left;
    cursor: pointer;
  }
  .av {
    display: grid;
    place-items: center;
    flex: none;
    width: 24px;
    height: 24px;
    overflow: hidden;
    border: 2px solid var(--ring);
    border-radius: 50%;
    background: #333;
    font-size: 11px;
    font-weight: 600;
  }
  .av img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  select {
    padding: 1px 2px;
    font-size: 12px;
  }
  .hint {
    margin: 0;
    font-size: 12px;
  }
</style>
