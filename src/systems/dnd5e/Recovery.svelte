<script lang="ts">
  import { t } from '../../renderer/lib/i18n.svelte';
  import type { Feature } from './features';
  let { feature, set }: { feature: Feature; set: (value: Feature['recovery']) => void } = $props();
</script>

{#if feature.uses}
  <label>{t('dnd.rest.recovery')}
    <select value={feature.recovery ?? 'manual'} onchange={e => set(e.currentTarget.value as Feature['recovery'])}>
      <option value="manual">{t('dnd.rest.manual')}</option>
      <option value="short">{t('dnd.rest.either')}</option>
      <option value="long">{t('dnd.sh.longRest')}</option>
    </select>
  </label>
{/if}
