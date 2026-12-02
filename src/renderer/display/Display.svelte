<script lang="ts">
  import Stage from '../lib/Stage.svelte';
  import { store } from '../lib/store.svelte';
  const role = new URLSearchParams(location.search).get('role');
</script>

<Stage app={store.state} role={role === 'scene' || role === 'maps' ? role : 'combined'} />
