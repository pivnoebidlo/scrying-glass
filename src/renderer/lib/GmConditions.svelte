<script lang="ts">
  import { dispatch, store } from './store.svelte';
  import { sheetRef } from './sheetusage.svelte';
  import { conditionsOf, editedConditions, type ConditionEdit } from '../../modules/initiative/conditions';
  import { systemOf } from '../../systems';
  import SheetConditions from './SheetConditions.svelte';

  let { system }: { system: string } = $props();
  const refOf = sheetRef();
  const ref = $derived(refOf?.());
  const active = $derived(ref && conditionsOf(store.state.initiative, ref));
  async function change(edit: ConditionEdit) {
    if (!ref || !active) return false;
    const target = { ...ref };
    const expected = editedConditions(active, edit, systemOf(system).tracker.conditions);
    if (!expected) return false;
    const state = await dispatch('initiative', 'changeConditions', { ref: target, edit });
    const next = conditionsOf(state.initiative, target);
    return !!next && expected.length === next.length && expected.every(c => next.includes(c));
  }
</script>

{#if ref && active}
  {#key ref.scope + ref.id}<SheetConditions {system} {active} {change} />{/key}
{/if}
