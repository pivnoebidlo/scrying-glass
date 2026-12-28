<script lang="ts">
  import type { Component } from 'svelte';
  import type { Card } from '../../shared/cards';
  import { advancementChanges, invalidAdvancementFields, readAdvancement, rebaseAdvancement, type AdvancementChange, type AdvancementStatus } from '../../shared/advancement';
  import { loc, type PackStats, type SystemPack } from '../../shared/syspack';
  import { advancementFields, sheetAdvancement } from '../../systems/packs';
  import { nativeAdvancementEditor } from '../../systems/sheets';
  import PackEditor from '../../systems/pack/Editor.svelte';
  import { t } from '../lib/i18n.svelte';

  let { card, pack, submission, token, lost, send }: {
    card: Card;
    pack?: SystemPack;
    submission?: AdvancementStatus;
    token: string;
    lost: boolean;
    send: (changes: AdvancementChange[]) => Promise<boolean>;
  } = $props();

  type Draft = { base: PackStats; next: PackStats };
  const storageKey = $derived(`advancement:${token}`);
  const fields = $derived(pack ? advancementFields(pack) : sheetAdvancement(card.system, card.stats));
  const keys = $derived(new Set(fields.map((f) => f.key)));
  const stats = $derived((card.stats ?? {}) as PackStats);
  let editing = $state(false);
  let base = $state.raw<PackStats>({});
  let next = $state<PackStats>({});
  let saving = $state(false);
  let failed = $state(false);
  let stored = $state(false);
  let NativeEditor = $state.raw<Component<any> | null>(null);
  const Editor = $derived(pack ? PackEditor : NativeEditor);
  const changes = $derived(advancementChanges(fields, base, next));
  const invalid = $derived(invalidAdvancementFields(fields, base, next));
  const stale = $derived(!!changes.length && !readAdvancement(changes, fields, stats));

  function readLocal(): Draft | null {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Draft | null;
      return raw?.base && raw?.next ? raw : null;
    } catch { return null; }
  }
  $effect(() => {
    void storageKey;
    stored = !!readLocal();
  });
  $effect(() => {
    if (pack) return;
    let active = true;
    void nativeAdvancementEditor(card).then((editor) => { if (active) NativeEditor = editor; });
    return () => { active = false; };
  });

  function updateLocal(draft: Draft | null) {
    try {
      if (draft) localStorage.setItem(storageKey, JSON.stringify(draft));
      else localStorage.removeItem(storageKey);
      stored = !!draft;
    } catch { /* The open editor still holds the draft. */ }
  }
  $effect(() => {
    if (editing) updateLocal(changes.length || invalid.length ? { base, next: $state.snapshot(next) } : null);
  });

  function start() {
    const saved = readLocal();
    base = saved?.base ?? structuredClone(stats);
    next = saved?.next ?? structuredClone(stats);
    if (!saved && submission?.status === 'returned') {
      // Reopen the returned choices against the current sheet for the player's review.
      next = rebaseAdvancement(fields, stats, submission.changes) ?? next;
    }
    failed = false;
    editing = true;
  }

  function rebase() {
    const updated = rebaseAdvancement(fields, stats, changes);
    if (!updated) return;
    base = structuredClone(stats);
    next = updated;
    failed = false;
    if (!advancementChanges(fields, base, next).length) updateLocal(null);
  }

  async function submit() {
    if (saving || !changes.length || stale || invalid.length) return;
    saving = true;
    failed = !(await send(changes));
    if (!failed) {
      editing = false;
      updateLocal(null);
    }
    saving = false;
  }

  function discard() {
    editing = false;
    updateLocal(null);
  }
</script>

<section class="advancement" aria-label={t('pl.adv.title')}>
  {#if submission?.status === 'pending'}
    <p role="status">{t('pl.adv.pending')}</p>
  {:else}
    {#if submission?.status === 'accepted'}<p role="status">{t('pl.adv.accepted')}</p>{/if}
    {#if submission?.status === 'returned'}
      <p role="status">{t('pl.adv.returned')}</p>
      {#if submission.comment}<p class="comment">{submission.comment}</p>{/if}
    {/if}
    {#if editing}
      <h2>{t('pl.adv.title')}</h2>
      <p>{t('pl.adv.editHint')}</p>
      {#if pack}
        <PackEditor bind:stats={next} system={card.system} lang={card.lang} kind="character" fields={keys} />
      {:else if NativeEditor}
        <NativeEditor bind:stats={next} system={card.system} advancement />
      {/if}
      {#if stale}
        <p role="status">{t('pl.adv.outdated')}</p>
        <button type="button" class="btn" onclick={rebase}>{t('pl.adv.rebase')}</button>
      {/if}
      {#if invalid.length}
        <p role="status">{t('pl.adv.invalid', { fields: invalid.map((field) => loc(field.title, card.lang)).join(', ') })}</p>
      {/if}
      {#if failed}<p role="alert">{t('pl.adv.sendFailed')}</p>{/if}
      <div class="actions">
        <button type="button" class="btn primary" onclick={submit} disabled={!changes.length || !!invalid.length || stale || saving || lost}>{t('pl.adv.send')}</button>
        <button type="button" class="btn" onclick={() => (editing = false)} disabled={saving}>{t('pl.adv.keep')}</button>
        <button type="button" class="btn" onclick={discard} disabled={saving}>{t('pl.adv.discard')}</button>
      </div>
    {:else}
      <button type="button" class="btn" onclick={start} disabled={!Editor}>{stored || submission?.status === 'returned' ? t('pl.adv.resume') : t('pl.adv.start')}</button>
    {/if}
  {/if}
</section>

<style>
  .advancement { margin-block: 12px; }
  h2 { font-size: 1.15rem; margin: 0; }
  p { margin: 4px 0 8px; }
  .comment { white-space: pre-wrap; overflow-wrap: anywhere; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-block: 10px; }
</style>
