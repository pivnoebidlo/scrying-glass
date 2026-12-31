<script lang="ts">
  import type { sheetAccess } from './lssRoom';
  import { Lock } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { peekEntry } from '../../renderer/lib/entry/peek.svelte';
  import { conditionEntry } from './conditions';
  import HpAdjust from '../HpAdjust.svelte';
  import { lssConditions, type CombatCommand, type RoomMember, type SheetAction, type HealthResult } from '../../shared/lssRoom';

  let { member, busy, status, send, trigger, prepare, allowed = [], updating = false }: {
    allowed?: ReturnType<typeof sheetAccess>['allowed'];
    updating?: boolean;
    trigger?: Snippet;
    prepare?: () => void;
    member: Pick<RoomMember, 'name' | 'actions' | 'temp' | 'current' | 'max' | 'heal' | 'damage'> & {
      details?: Pick<NonNullable<RoomMember['details']>, 'conditions' | 'exhaustion' | 'resources' | 'charges'>;
    };
    busy: boolean;
    status?: HealthResult | 'pending';
    send: (action: CombatCommand) => Promise<void>;
  } = $props();
  const hp = $derived((member.current ?? '—') + '/' + (member.max ?? '—'));
  let opened = $state(false);
  let dialog = $state<HTMLDialogElement>();
  function showCondition(name: string) {
    dialog?.close();
    peekEntry(conditionEntry(name));
  }
  function addCondition(input: HTMLSelectElement) {
    const condition = lssConditions.find(id => id === input.value);
    input.value = '';
    if (condition && !busy) void send({ type: 'condition.add', condition });
  }
  let temp = $state<number | undefined>();
  const details = $derived(member.details);
  const can = (type: SheetAction['type']) => member.actions?.includes(type);
  const validTemp = $derived(temp != null && Number.isSafeInteger(temp) && temp >= 0);
  async function setTemp() {
    if (busy || !validTemp || temp == null) return;
    await send({ type: 'hp.temp.set', amount: temp });
    if (status === 'saved' || status === 'unchanged') temp = undefined;
  }
</script>

{#if trigger}
  <button class="trigger" onclick={() => { temp = undefined; opened = true; prepare?.(); dialog?.showModal(); }} aria-haspopup="dialog"
    title={t('dnd.room.actions')} aria-label={member.name + ' · ' + t('dnd.room.actions') + ' · ' + (updating ? t('dnd.room.updating') : hp)}>
    {@render trigger()} <span aria-hidden="true">⌄</span>
  </button>
  <dialog bind:this={dialog} onclose={() => opened = false} aria-label={member.name + ' · LSS'}>
    <header>
      <strong>{member.name} · LSS</strong>
      <button class="btn" onclick={() => dialog?.close()}>{t('dnd.room.close')}</button>
    </header>
    {#if updating}
      <p role="status">{t('dnd.room.updating')}</p>
    {:else if opened}
      <p>{allowed.length ? t('dnd.room.direct', { list: allowed.map(key => t(`dnd.access.${key}`)).join(', ') }) : t('dnd.room.reading')}</p>
      {@render controls()}
    {/if}
  </dialog>
{:else}
  <div class="phone">
    {@render controls()}
  </div>
{/if}

{#snippet controls()}
  <fieldset disabled={busy}>
    {#if trigger || member.damage || member.heal}
      <section>
        <strong>{t('dnd.room.hp')} · {hp}{#if member.temp && !can('hp.temp.set')} +{member.temp}{/if}</strong>
        {#if member.damage || member.heal}
          <HpAdjust name={member.name} integer disabled={busy} damage={!!member.damage} heal={!!member.heal} apply={send} />
        {/if}
      </section>
    {/if}
    {#if can('hp.temp.set')}
      <section>
        <label>{t('dnd.room.temp')} · {member.temp ?? 0}
          <input type="number" min="0" step="1" bind:value={temp} placeholder="0" />
        </label>
        <button class="btn" disabled={!validTemp || temp === (member.temp ?? 0)} onclick={setTemp}>{t('dnd.room.replace')}</button>
        {#if trigger}<small>{t('dnd.room.tempHint')}</small>{/if}
      </section>
    {/if}
    {#if details?.conditions && (details.conditions.length || can('condition.add'))}
      {@const available = lssConditions.filter(id => !details?.conditions?.some(c => c.id === id))}
      <section>
        <strong>{t('dnd.room.conditions')}</strong>
        {#if can('condition.add') && available.length}
          <select aria-label={t('init.addCondition')} onchange={e => addCondition(e.currentTarget)}>
            <option value="">+ {t('init.addCondition')}</option>
            {#each available as id}<option value={id}>{t(`dnd.cond.${id}`)}</option>{/each}
          </select>
        {/if}
        {#if details.conditions.length}
          <div class="chips">
            {#each details.conditions as item (item.id)}
              {@const name = t(`dnd.cond.${item.id}`)}
              <span class="effect">
                <button class="info" title={t('init.condHint')} onclick={() => showCondition(name)}>{name}</button>
                {#if item.locked}<span title={t('dnd.room.lockedCondition')} aria-label={t('dnd.room.lockedCondition')}><Lock size={13} /></span>
                {:else if can('condition.remove')}
                  <button aria-label={t('init.condOff') + ' · ' + name} onclick={() => send({ type: 'condition.remove', condition: item.id })}>×</button>
                {/if}
              </span>
            {/each}
          </div>
        {/if}
        {#if details.conditions.some(c => c.locked)}<small>{t('dnd.room.lockHint')}</small>{/if}
      </section>
    {/if}
    {#if details?.exhaustion != null && (trigger || details.exhaustion || can('exhaustion.adjust'))}
      <section>
        <strong><button class="info" onclick={() => showCondition(t('dnd.cond.exhaustion'))}>{t('dnd.cond.exhaustion')}</button> · {details.exhaustion}/6</strong>
        {#if can('exhaustion.adjust')}
          {#each [-1, 1] as delta}
            <button class="btn" disabled={delta < 0 ? details.exhaustion <= 0 : details.exhaustion >= 6}
              aria-label={t('dnd.cond.exhaustion') + (delta < 0 ? ' −1' : ' +1')}
              onclick={() => send({ type: 'exhaustion.adjust', delta: delta < 0 ? -1 : 1 })}>{delta < 0 ? '−' : '+'}</button>
          {/each}
        {/if}
      </section>
    {/if}
    {#if details?.charges?.length}
      <section data-jump="charges">
        <strong>{t('dnd.room.charges')}</strong>
        {#each details.charges as spell}
          <div class="row">
            <span>{spell.name} · {spell.current}/{spell.max}</span>
            {#if can('spell.charge.spend')}
              <button class="btn" aria-label={t('dnd.room.spendCharge') + ' · ' + spell.name} disabled={spell.current < 1}
                onclick={() => send({ type: 'spell.charge.spend', spellId: spell.id })}>{t('dnd.room.spendCharge')}</button>
            {:else}
              <span>{t('dnd.room.reading')}</span>
            {/if}
          </div>
        {/each}
      </section>
    {/if}
    {#if details?.resources.length}
      <section data-jump="resources">
        <strong>{t('dnd.room.resources')}</strong>
        {#each details.resources as r}
          {@const resourceId = r.id}
          <div class="row">
            <span>{r.name} · {r.current}{r.max == null ? '' : '/' + r.max}</span>
            {#if !resourceId || (!can('resource.current.adjust') && !(can('resource.current.reset') && r.max != null))}
              <span>{t('dnd.room.reading')}</span>
            {/if}
            {#if resourceId && can('resource.current.adjust')}
              <button class="btn" aria-label={r.name + ' −1'} disabled={r.current <= 0}
                onclick={() => send({ type: 'resource.current.adjust', resourceId, delta: -1 })}>−</button>
              <button class="btn" aria-label={r.name + ' +1'} disabled={r.max != null && r.current >= r.max}
                onclick={() => send({ type: 'resource.current.adjust', resourceId, delta: 1 })}>+</button>
            {/if}
            {#if resourceId && can('resource.current.reset') && r.max != null}
              <button class="btn" disabled={r.current === r.max}
                onclick={() => send({ type: 'resource.current.reset', resourceId })}>{t('dnd.room.reset')}</button>
            {/if}
          </div>
        {/each}
      </section>
    {/if}
  </fieldset>
  <footer role="status">{status ? t(`dnd.room.${status}`) : ''}</footer>
{/snippet}

<style>
  .effect { padding-right: 6px; gap: 4px; display: inline-flex; align-items: center; border-radius: var(--radius-m); background: var(--accent-soft); }
  .effect button, .info { min-height: 42px; min-width: 40px; background: transparent; color: inherit; border: 0; cursor: pointer; font: inherit; }
  .info { text-decoration: underline dotted; text-underline-offset: 3px; }
  .trigger { padding: 4px; background: transparent; color: inherit; border: 0; border-radius: var(--radius-s); font: inherit; cursor: pointer; }
  .trigger:hover, .trigger:focus-visible { background: var(--accent-soft); }
  .trigger span { color: var(--text-muted); }
  dialog { text-align: left; width: min(510px, 90vw); max-height: 85vh; padding: 0 18px; color: var(--text-normal); background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-m); white-space: normal; font-size: 13px; }
  dialog::backdrop { background: rgb(0 0 0 / 55%); }
  header, section, label, .chips, .row { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }
  header, footer { position: sticky; background: var(--bg-secondary); padding: 12px 0; z-index: 1; }
  header { top: 0; justify-content: space-between; font-size: 15px; }
  footer { bottom: 0; min-height: 38px; }
  p, small { color: var(--text-muted); line-height: 1.4; margin: 0 0 8px; }
  fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
  section { border-top: 1px solid var(--border); padding: 12px 0; }
  label, .row span, section strong { flex: 1; overflow-wrap: anywhere; }
  .row, small, .chips { flex-basis: 100%; }
  input { width: 74px; margin-left: auto; }
  dialog select { max-width: 100%; }
  section .btn { padding: 5px 9px; }
  .phone { margin-bottom: 12px; }
  .phone section { padding: 6px 0; }
  .phone select { min-height: 42px; max-width: 100%; font-size: 16px; }
  .phone footer { position: static; min-height: 1.6em; padding: 3px 0; font-size: 13px; color: var(--text-muted); background: transparent; }
  .phone input { width: 58px; font-size: 16px; }
  .phone .row span { min-width: 90px; }
  .phone .btn, .phone input { min-height: 42px; min-width: 42px; justify-content: center; }
  .phone :global(.adjust) { grid-template-columns: 44px 60px 44px; }
  .phone :global(.adjust > *) { min-height: 44px; font-size: 16px; }
</style>
