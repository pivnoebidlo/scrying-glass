<!-- Вкладка «Инициатива»: таблица участников боя для мастера. -->
<script lang="ts">
  import { locale, t } from '../../../renderer/lib/i18n.svelte';
  import { ChevronLeft, ChevronRight, Dices, Save, Eye, EyeOff, Heart, HeartOff, ScrollText, Square, Swords, Trash2, X } from '@lucide/svelte';
  import { bestiary } from '../../bestiary/ui/cards.svelte';
  import type { ModuleProps } from '../../../renderer/lib/contrib';
  import { dispatch } from '../../../renderer/lib/store.svelte';
  import { defeated, ordered } from '../order';
  import { SIDES, type Combatant, type Side } from '../types';
  import { peekEntry, peekEntryAt } from '../../../renderer/lib/entry/peek.svelte';
  import AvatarPick from './AvatarPick.svelte';
  import QuickAdd from './QuickAdd.svelte';
  import StripControls from './StripControls.svelte';
  import EncounterView from './EncounterView.svelte';
  import { newEncounterName, ui } from './ui.svelte';
  import { currentSystem } from '../../../shared/adventures';
  import { systemOf } from '../../../systems';
  import { aboutFight, systemUi, trackerCells } from '../../../systems/ui';
  import { conditionValue } from '../../../systems/tracker';
  import { loc } from '../../../shared/syspack';

  let { ms, app }: ModuleProps<'initiative'> = $props();

  // Открыта заготовка боя (выбрана в боковой панели) — показываем её редактор.
  const encounter = $derived(ui.encounter ? ms.encounters.find((e) => e.id === ui.encounter) : undefined);

  // Сохранить противников и союзников текущего боя как заготовку (партия не входит).
  function saveAsEncounter() {
    const id = crypto.randomUUID();
    dispatch('initiative', 'createEncounter', { id, name: newEncounterName(ms), adventure: app.adventures.current, fromFight: true });
    ui.encounter = id;
  }

  // Что показывать у участника, решает система приключения: хиты и КД или стресс и последствия.
  const system = $derived(currentSystem(app.adventures));
  const tracker = $derived(systemOf(system).tracker);
  // What the system says about the fight (D&D: how hard it is).
  const AboutFight = $derived(aboutFight(system));
  const Cells = $derived(trackerCells(system));
  const ConcentrationCheck = $derived(systemUi(system)?.concentrationCheck);
  const ConditionEditor = $derived(systemUi(system)?.conditionEditor);

  const list = $derived(ordered(ms.combatants));
  const running = $derived(ms.turn !== null);


  // Число из поля или null, если поле пустое.
  // A valued condition of the system («Frightened 2»): its name and number, else null.
  const valued = (cond: string) => {
    const v = conditionValue(cond);
    return v.value !== null && tracker.conditions.valued?.includes(v.name) ? (v as { name: string; value: number }) : null;
  };
  const num = (v: string) => (v.trim() === '' || isNaN(Number(v)) ? null : Number(v));

  const update = (c: Combatant, changes: Partial<Omit<Combatant, 'id'>>) => dispatch('initiative', 'update', { id: c.id, changes });

  // Аспект (Fate) вводится текстом: Enter — добавить.
  function addAspect(c: Combatant, input: HTMLInputElement) {
    const v = input.value.trim();
    if (v && !c.conditions.includes(v)) dispatch('initiative', 'toggleCondition', { id: c.id, condition: v });
    input.value = '';
  }

  function clearFight() {
    if (confirm(t('init.clearConfirm'))) {
      dispatch('initiative', 'clearFight');
    }
  }
</script>

{#if encounter}
  <EncounterView e={encounter} />
{:else}
<div class="view">
  <header class="head">
    <div class="round">
      {#if running}<span class="label faint">{t('init.roundLabel')}</span> <span class="n">{ms.round}</span>{:else}<span class="faint">{t('init.notStarted')}</span>{/if}
    </div>
    {#if running}
      <button class="btn" title={t('init.prevTurn')} onclick={() => dispatch('initiative', 'prev')}><ChevronLeft size={14} /></button>
      <button class="btn primary" onclick={() => dispatch('initiative', 'next')}>{t('init.nextTurnBtn')} <ChevronRight size={14} /></button>
      <button class="btn" onclick={() => dispatch('initiative', 'end')}><Square size={13} /> {t('init.end')}</button>
    {:else}
      <button class="btn primary" disabled={!list.length} onclick={() => dispatch('initiative', 'start')}><Swords size={14} /> {t('init.startFight')}</button>
    {/if}
    <div class="spacer"></div>
    {#if AboutFight}<AboutFight list={ms.combatants} />{/if}
    {#if !tracker.roll.none}
      <button class="btn" title={tracker.roll.title} onclick={() => dispatch('initiative', 'rollNpcs', { system })}>
        <Dices size={14} /> {tracker.roll.label}
      </button>
    {/if}
    <StripControls d={ms.display} />
    <label class="show" title={t('init.stripHint')}>
      <input type="checkbox" checked={ms.showToPlayers} onchange={(e) => dispatch('initiative', 'setShowToPlayers', { value: e.currentTarget.checked })} />
      {t('init.toPlayers')}
    </label>
    <button class="icon-btn" title={t('init.saveAsEnc')} disabled={!ms.combatants.some((c) => c.side !== 'party')} onclick={saveAsEncounter}
      ><Save size={15} /></button
    >
    <button class="icon-btn" title={t('init.clearEnemies')} onclick={clearFight}><Trash2 size={15} /></button>
  </header>

  {#if list.length}
    <table>
      <thead>
        <tr>
          <th class="c-init" title={tracker.init.title}>{tracker.init.label}</th>
          <th></th>
          <th>{t('init.name')}</th>
          <Cells head />
          <th>{tracker.conditions.label}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {#each list as c (c.id)}
          {@const skill = loc(c.entry?.initiativeSkill, locale.lang)}
          <tr class:turn={ms.turn === c.id} class:down={defeated(c)} class:hidden-row={c.hidden}>
            <td class="c-init">
              <div class:with-roll={skill && !tracker.roll.none}>
                <input type="text" inputmode="numeric" value={c.init ?? ''} placeholder="—" onchange={(e) => update(c, { init: num(e.currentTarget.value) })} />
                {#if skill && !tracker.roll.none}
                  <button class="icon-btn" title={t('init.rollSkill', { skill })} onclick={() => dispatch('initiative', 'rollOne', { id: c.id, system })}><Dices size={14} /></button>
                {/if}
              </div>
            </td>
            <td><AvatarPick {c} /></td>
            <td class="c-name">
              <input class="name" type="text" value={c.name} title={c.entry ? c.name : undefined} onchange={(e) => update(c, { name: e.currentTarget.value.trim() || c.name })} />
              <span class="side faint">
                <!-- Сторону можно поменять прямо в бою: союзник, на которого напали, становится противником. -->
                <select class="side-select" value={c.side} title={t('init.side')} onchange={(e) => update(c, { side: e.currentTarget.value as Side })}>
                  {#each Object.entries(SIDES) as [v, title] (v)}<option value={v}>{title}</option>{/each}
                </select>{skill || c.bonus ? ` · ${skill || tracker.bonus.short} ${c.bonus >= 0 && (skill || !tracker.bonus.from) ? '+' : ''}${c.bonus}` : ''}
              </span>
            </td>
            <Cells {c} />
            <td class="c-cond">
              {#snippet local()}
                {#each c.conditions.filter(name => !tracker.concentration?.is(name)) as cond (cond)}
                  {@const entry = tracker.conditions.entry}
                  {@const v = valued(cond)}
                  <span class="chip">
                    {#if v}<button class="step" title={t('init.condLess')} onclick={() => dispatch('initiative', 'setCondition', { id: c.id, from: cond, to: v.value > 1 ? `${v.name} ${v.value - 1}` : null })}>−</button>{/if}
                    {#if entry}
                      <button class="cond" title={t('init.condHint')} onclick={() => peekEntry(entry(cond))}>{cond}</button>
                    {:else}
                      <span>{cond}</span>
                    {/if}
                    {#if v}<button class="step" title={t('init.condMore')} onclick={() => dispatch('initiative', 'setCondition', { id: c.id, from: cond, to: `${v.name} ${v.value + 1}` })}>+</button>{/if}
                    <button class="off" title={t('init.condOff')} onclick={() => dispatch('initiative', 'toggleCondition', { id: c.id, condition: cond })}><X size={10} /></button>
                  </span>
                {/each}
              {/snippet}
              {#snippet picker()}
                {#if tracker.conditions.free}
                  <!-- Free text, with the system's own list (if it has one) as suggestions. -->
                  <input
                    class="add-aspect"
                    type="text"
                    list={tracker.conditions.list.length ? `cond-${c.id}` : undefined}
                    placeholder={tracker.conditions.add ?? t('init.aspect')}
                    title={t('init.aspectHint')}
                    onkeydown={(e) => e.key === 'Enter' && addAspect(c, e.currentTarget)}
                    onblur={(e) => addAspect(c, e.currentTarget)}
                  />
                  {#if tracker.conditions.list.length}
                    <datalist id="cond-{c.id}">{#each tracker.conditions.list.filter((x) => !c.conditions.includes(x)) as cond (cond)}<option value={cond}></option>{/each}</datalist>
                  {/if}
                {:else}
                  <select
                    class="add-cond"
                    value=""
                    aria-label={t('init.addCondition') + ' · ' + c.name}
                    title={ConditionEditor ? undefined : t('init.addCondition')}
                    onchange={(e) => {
                      const v = e.currentTarget.value;
                      // A condition with a value starts at 1.
                      if (v) dispatch('initiative', 'toggleCondition', { id: c.id, condition: tracker.conditions.valued?.includes(v) ? `${v} 1` : v });
                      e.currentTarget.value = '';
                    }}
                  >
                    <option value="">+</option>
                    {#each tracker.conditions.list.filter((x) => !tracker.concentration?.is(x) && !c.conditions.some((y) => conditionValue(y).name === x)) as cond (cond)}<option value={cond}>{cond}</option>{/each}
                  </select>
                {/if}
              {/snippet}
              {#if ConditionEditor}
                <ConditionEditor {c} {local} {picker} />
              {:else}
                {@render local()}
                {@render picker()}
              {/if}
            </td>
            <td class="c-act">
              {#if c.entry}
                {@const entry = c.entry}
                <button class="icon-btn" title={t('init.openEntry')} onclick={() => peekEntryAt(entry.path, entry.title)}><ScrollText size={14} /></button>
              {:else if c.card}
                {@const ref = c.card}
                <button class="icon-btn" title={t('init.statblock')} onclick={() => bestiary.show(ref)}><ScrollText size={14} /></button>
              {/if}
              {#if ms.display.wounds}
                <button
                  class="icon-btn"
                  class:off={c.hideWounds}
                  title={c.hideWounds ? t('init.woundsHidden') : t('init.hideWounds')}
                  onclick={() => update(c, { hideWounds: !c.hideWounds })}
                >
                  {#if c.hideWounds}<HeartOff size={14} />{:else}<Heart size={14} />{/if}
                </button>
              {/if}
              <button class="icon-btn" title={c.hidden ? t('init.hidden') : t('init.hide')} onclick={() => update(c, { hidden: !c.hidden })}>
                {#if c.hidden}<EyeOff size={14} />{:else}<Eye size={14} />{/if}
              </button>
              <button class="icon-btn" title={t('init.removeFromFight')} onclick={() => dispatch('initiative', 'remove', { id: c.id })}><X size={14} /></button>
            </td>
          </tr>
          {#if ConcentrationCheck && c.focus?.checks.length}
            <tr><td colspan="8"><ConcentrationCheck {c} {system} /></td></tr>
          {/if}
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="faint empty">
      {t('init.empty')}
    </p>
  {/if}

  <QuickAdd />
</div>
{/if}

<style>
  .view {
    padding: 16px 20px;
  }
  .head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .round {
    min-width: 110px;
    font-size: 16px;
  }
  .round .n {
    font-size: 20px;
    font-weight: 600;
  }
  .spacer {
    flex: 1;
  }
  .show {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--text-muted);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  table :global(th) {
    padding: 4px 6px;
    color: var(--text-faint);
    font-size: 11px;
    font-weight: 500;
    text-align: left;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  table :global(td) {
    padding: 4px 6px;
    border-top: 1px solid var(--border);
    vertical-align: middle;
  }
  tr.turn :global(td) {
    background: var(--accent-soft);
  }
  tr.turn :global(td:first-child) {
    box-shadow: inset 3px 0 0 var(--accent);
  }
  tr.down {
    opacity: 0.45;
  }
  tr.hidden-row .name {
    font-style: italic;
  }
  table :global(td input[type='text']) {
    width: 100%;
    padding: 3px 5px;
    border-color: transparent;
    background: none;
  }
  table :global(td input[type='text']:hover) {
    border-color: var(--border);
  }
  .c-init {
    width: 56px;
  }
  .c-init input {
    font-size: 15px;
    font-weight: 600;
    text-align: center;
  }
  .with-roll {
    display: flex;
    align-items: center;
  }
  .with-roll input {
    min-width: 0;
  }
  .with-roll .icon-btn {
    flex: none;
    padding: 3px;
  }
  .c-name {
    min-width: 140px;
  }
  .side {
    display: block;
    padding-left: 6px;
    font-size: 11px;
  }
  .side-select {
    padding: 0 2px;
    border-color: transparent;
    background: none;
    color: var(--text-faint);
    font-size: 11px;
    cursor: pointer;
  }
  .side-select:hover {
    border-color: var(--border);
    color: var(--text-normal);
  }
  .c-cond {
    max-width: 260px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin: 1px 2px;
    padding: 1px 6px;
    border: 0;
    border-radius: 999px;
    background: var(--bg-active);
    font-size: 11px;
  }
  .chip button {
    display: inline-flex;
    align-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .chip .cond:hover {
    color: var(--accent);
    text-decoration: underline dotted;
  }
  .chip .step {
    padding: 0 3px;
    border: 0;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .chip .off {
    color: var(--text-faint);
  }
  .chip .off:hover {
    color: var(--text-normal);
  }
  .add-aspect {
    width: 90px !important;
    font-size: 12px;
  }
  .add-cond {
    width: 36px;
    padding: 1px 4px;
    font-size: 12px;
  }
  .c-act {
    width: 92px;
    text-align: right;
    white-space: nowrap;
  }
  .empty {
    padding: 24px 0;
  }
  /* Ранения этого участника игроки не видят. */
  .off {
    color: var(--accent);
  }
</style>
