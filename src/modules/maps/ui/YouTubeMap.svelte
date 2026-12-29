<script module lang="ts">
  import type { ClipError } from '../../../shared/youtubeMap';

  // Keep the form and cancellation available when switching sidebars during an import.
  let open = $state(false);
  let url = $state('');
  let start = $state(0);
  let seconds = $state(30);
  let running = $state(false);
  let error = $state<ClipError>();
</script>

<script lang="ts">
  import { Download } from '@lucide/svelte';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { youtubeId } from '../../../shared/youtubeMap';

  let { select }: { select: (path: string) => void } = $props();
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (running) return;
    if (!youtubeId(url)) { error = 'invalid'; return; }
    running = true;
    error = undefined;
    try {
      const result = await window.api.importMapClip({ url, start, seconds });
      if ('error' in result) error = result.error;
      else {
        open = false;
        select(result.path);
      }
    } catch {
      error = 'convert';
    } finally {
      running = false;
    }
  }
</script>

<button class="btn" aria-expanded={open} disabled={running} onclick={() => open = !open}>
  <Download size={14} /> YouTube
</button>
{#if open}
  <form onsubmit={submit}>
    <label>{t('maps.clip.url')}
      <input type="url" required bind:value={url} placeholder="https://youtu.be/…" disabled={running} />
    </label>
    <div class="row">
      <label>{t('maps.clip.start')}<input type="number" min="0" max="86400" required bind:value={start} disabled={running} /></label>
      <label>{t('maps.clip.seconds')}<input type="number" min="5" max="120" required bind:value={seconds} disabled={running} /></label>
    </div>
    <small>{t('maps.clip.hint')}</small>
    {#if running}
      <progress aria-label={t('maps.clip.working')}></progress>
      <button class="btn" type="button" onclick={() => window.api.cancelMapClip()}>{t('maps.clip.stop')}</button>
    {:else}
      <button class="btn" type="submit">{t('maps.clip.save')}</button>
    {/if}
    {#if error}<small role="alert">{t(`maps.clip.${error}`)}</small>{/if}
  </form>
{/if}

<style>
  form { flex: 1 0 100%; display: grid; gap: 8px; padding: 8px 2px; min-width: 0; }
  label { display: grid; gap: 4px; min-width: 0; font-size: 12px; }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  input, progress { width: 100%; min-width: 0; box-sizing: border-box; }
  small { line-height: 1.4; color: var(--text-muted); overflow-wrap: anywhere; }
  [role="alert"] { color: var(--text-normal); }
</style>
