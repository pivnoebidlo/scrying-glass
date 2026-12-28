<script lang="ts">
  import { assetUrl, thumb } from '../../../shared/vault';
  import type { Combatant } from '../types';

  let { c, small = false }: { c: Combatant; small?: boolean } = $props();
  const url = $derived(c.portrait && assetUrl(c.portrait));
  let failed = $state<string>();
</script>

{#if url && failed !== url}
  <img src={small ? thumb(url, 48) : url} alt="" onerror={() => failed = url ?? undefined} />
{:else}
  <span>{c.name.slice(0, 1).toUpperCase()}</span>
{/if}

<style>
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
