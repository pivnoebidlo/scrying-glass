<script lang="ts">
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { loc, type SystemPack } from '../../../shared/syspack';
  import { advancementFields, sheetAdvancement } from '../../../systems/packs';
  import type { AdvancementRequest, AdvancementReview, AdvancementValue } from '../../../shared/advancement';

  let { request, pack }: { request: AdvancementRequest; pack?: SystemPack } = $props();
  const fields = $derived(new Map((pack ? advancementFields(pack) : sheetAdvancement(request.system)).map((field) => [field.key, field])));
  let comment = $state('');
  let busy = $state(false);
  let error = $state<'conflict' | 'unavailable' | null>(null);

  function display(value: AdvancementValue): string {
    if (value === null || value === '') return '—';
    if (Array.isArray(value)) return value.map(display).join('\n') || '—';
    if (typeof value === 'object') return Object.values(value).filter((cell) => cell !== '').map(display).join(' · ') || '—';
    return String(value);
  }

  async function resolve(review: AdvancementReview) {
    busy = true;
    error = null;
    try {
      const { scope, id } = request.ref;
      const result = await window.api.reviewAdvancement({ scope, id }, request.id, review, review === 'returned' ? comment : undefined);
      if (result !== 'ok') error = result;
    } catch {
      error = 'unavailable';
    } finally {
      busy = false;
    }
  }
</script>

<details>
  <summary>{request.name}</summary>
  {#each request.changes as change (change.key)}
    {@const field = fields.get(change.key)}
    <dl>
      <dt>{loc(field?.title, request.lang) || change.key}</dt>
      <dd><span>{t('pl.adv.before')}</span><pre>{field?.display?.(change.before, request.lang, change.after) ?? display(change.before)}</pre></dd>
      <dd><span>{t('pl.adv.after')}</span><pre>{field?.display?.(change.after, request.lang, change.before) ?? display(change.after)}</pre></dd>
    </dl>
  {/each}
  <label>
    <span>{t('pl.adv.comment')}</span>
    <textarea rows="2" maxlength="1000" bind:value={comment}></textarea>
  </label>
  {#if error}<p role="alert">{t(error === 'conflict' ? 'pl.adv.conflict' : 'pl.adv.reviewFailed')}</p>{/if}
  <div class="actions">
    <button class="btn primary" onclick={() => resolve('accepted')} disabled={busy}>{t('pl.adv.accept')}</button>
    <button class="btn" onclick={() => resolve('returned')} disabled={busy}>{t('pl.adv.return')}</button>
  </div>
</details>

<style>
  details { margin-block: 4px; padding: 6px; border: 1px solid var(--border); border-radius: var(--radius-s); }
  summary { cursor: pointer; font-weight: 600; }
  dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 8px; margin: 8px 0; }
  dt { grid-column: 1 / -1; font-weight: 600; }
  dd { min-width: 0; margin: 0; }
  dd span, label span { color: var(--text-muted); font-size: 11px; }
  pre { margin: 0; max-height: 7em; overflow: auto; font: inherit; white-space: pre-wrap; overflow-wrap: anywhere; }
  label { display: grid; gap: 3px; margin-block: 8px; }
  textarea { min-width: 0; resize: vertical; }
  .actions { display: flex; flex-wrap: wrap; gap: 4px; }
  [role="alert"] { color: var(--warning); }
</style>
