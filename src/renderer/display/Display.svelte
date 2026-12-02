<script lang="ts">
  import Stage from '../lib/Stage.svelte';
  import { store } from '../lib/store.svelte';

  const param = new URLSearchParams(location.search).get('id');
  const id = param === null ? null : Number(param);
  const targets = $derived(store.displayTargets);
</script>

{#if targets && (id === targets.main || id === targets.additional)}
  <Stage app={store.state} content={targets.content} additional={id === targets.additional} />
{/if}
