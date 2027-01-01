<script lang="ts">
  import { t } from '../../renderer/lib/i18n.svelte';

  let failed = $state(false);
  let busy = $state(false);
  async function accept() {
    busy = true;
    try {
      failed = !(await window.api.lssLabReturn?.());
    } catch {
      failed = true;
    } finally {
      busy = false;
    }
  }
</script>

<div class="lab-return">
  <small>{t('dnd.lab.hint')}</small>
  <button class="btn" disabled={busy} onclick={accept}>{t('dnd.lab.use')}</button>
  {#if failed}<small role="alert">{t('dnd.lab.error')}</small>{/if}
</div>

<style>
  .lab-return { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1 1 340px; }
  [role="alert"] { color: var(--danger); }
</style>
