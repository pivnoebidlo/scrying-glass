<script lang="ts">
  import { Moon, Coffee } from '@lucide/svelte';
  import type { Card, CardRef } from '../../shared/cards';
  import type { PlayerUsage } from '../../shared/players';
  import type { RestCandidate, RestRequest, RestTarget } from '../../shared/rest';
  import type { SheetHealth } from '../../renderer/lib/sheetusage.svelte';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { isCharacter } from './character';
  import { featureKey, localFeatures } from './features';
  import { healingInput, hitDice, recoveryKeys, restRule } from './rest';
  import { roomRest, runRoomRest, type Choices, type RestLine } from './roomRest';

  let { hero }: { hero?: { card: Card; ref?: CardRef | null; health: SheetHealth; usage: PlayerUsage } } = $props();
  let dialog = $state<HTMLDialogElement>();
  let kind = $state<RestRequest['kind']>('short');
  let rows = $state<RestCandidate[]>([]);
  let choices = $state<Choices[]>([]);
  let reports = $state<{ name: string; lines: RestLine[] }[]>([]);
  let progress = $state('');
  let checked = $state<boolean[]>([]);
  let results = $state<ReturnType<typeof healingInput>[]>([]);
  let counts = $state<string[]>([]);
  let inputs = $state<string[]>([]);
  let busy = $state(false);
  let failed = $state(false);
  let done = $state(false);
  $effect(() => {
    if (!done) return;
    const timer = setTimeout(() => done = false, 3500);
    return () => clearTimeout(timer);
  });
  const individual = $derived(hero && isCharacter(hero.card.stats) ? hitDice(hero.card.stats, hero.usage) : null);

  function changeHealing(i: number, text: string) {
    inputs[i] = text;
    results[i] = healingInput(text, results[i]);
  }
  function reported(i: number) {
    const count = counts[i]?.trim() ?? '';
    if (kind === 'short') return { healing: results[i]?.healing ?? NaN, dice: /^\d*$/.test(count) ? Number(count) : NaN };
  }
  function plan(row: RestCandidate, i: number) {
    if (!row.hp || !isCharacter(row.card.stats)) return;
    const { card, hp, usage } = row;
    const dice = hitDice(row.card.stats, usage);
    const request: RestRequest = { type: 'rest', kind, rolls: [], total: reported(i), before: { ...hp }, spent: dice.spent,
      counters: recoveryKeys(row.card.stats, kind === 'long').map(key => usage[key] ?? 0) };
    const result = restRule(card.system)(card.stats, hp, usage, request);
    const blocked = hp.current === 0 && (kind === 'long' || card.system === 'dnd5e-2024');
    const restored = result && localFeatures(row.card.stats).filter(f => usage[featureKey(f.id)] && !result.usage[featureKey(f.id)]);
    const slots = result && Object.entries(usage).reduce((n, [k, spent]) => n + (k.startsWith('slot:') && !result.usage[k] ? spent : 0), 0);
    return { request, dice, result, blocked, restored, slots, left: result && hitDice(row.card.stats, result.usage).left };
  }
  const plans = $derived(rows.map(plan));
  const remotePlans = $derived(rows.map((row, i) => row.remote &&
    roomRest(row.remote, row.card.system, kind, [], choices[i] ?? { resources: [], exhaustion: false }, reported(i))));
  const selected = $derived(rows.map((_, i) => i).filter(i => checked[i] && (plans[i] ?? remotePlans[i])?.blocked === false));
  const ready = $derived(selected.length && selected.every(i => plans[i]?.result || remotePlans[i]?.valid));
  function switchRest(next: RestRequest['kind']) {
    if (kind === next) return;
    kind = next;
    choices = rows.map(() => ({ resources: [], exhaustion: false }));
  }
  async function open(next: RestRequest['kind']) {
    kind = next;
    failed = done = false;
    busy = true;
    rows = [];
    reports = [];
    progress = '';
    dialog?.showModal();
    try {
      if (hero) {
        const { current, max, temp } = hero.health;
        rows = [{ card: hero.card, ref: hero.ref ?? { scope: 'vault', id: '' }, hp: { current, max, temp }, usage: hero.usage }];
      } else rows = await window.api.restParty();
      results = rows.map(() => healingInput(''));
      counts = rows.map(() => '');
      inputs = rows.map(() => '');
      choices = rows.map(() => ({ resources: [], exhaustion: false }));
      checked = rows.map(row => !!row.hp || !!row.remote);
    } catch { failed = true; }
    finally { busy = false; }
  }
  async function apply() {
    if (!ready || busy) return;
    busy = true;
    try {
      const targets: RestTarget[] = [];
      rows.forEach((row, i) => {
        const p = plans[i];
        if (checked[i] && p?.result) targets.push({ ref: { ...row.ref }, request: p.request });
      });
      if (hero) {
        const first = targets[0];
        if (!first) return;
        failed = !(await hero.health.rest(first.request));
        if (!failed) { dialog?.close(); done = true; }
        return;
      }
      const result: typeof reports = [];
      const localOK = !targets.length || await window.api.restSheets(targets);
      const handled = new Set<string>();
      for (const i of selected) {
        const row = rows[i]!;
        const remote = remotePlans[i];
        const name = row.card.name;
        if (!remote) {
          result.push({ name, lines: [{ label: 'Scrying Glass', status: localOK ? 'local' : 'skipped' }] });
          continue;
        }
        progress = name;
        const id = remote.member.id;
        const lines: RestLine[] = handled.has(id) ? [{ label: 'LSS', status: 'skipped' }] :
          await runRoomRest(remote, (command, expected) => window.api.lssSheetCommand(row.ref.id, id, command, expected));
        handled.add(id);
        result.push({ name: name + ' · LSS', lines });
      }
      reports = result;
      progress = '';
    } catch { failed = true; }
    finally { busy = false; }
  }
</script>

{#snippet healing(i: number, left: number)}
  {#if kind === 'short'}
    {@const result = results[i]}
    <label class="dice">{t('dnd.rest.gain')}
      <input type="text" disabled={busy} placeholder={t('dnd.rest.example')} value={inputs[i]}
        autocomplete="off" spellcheck="false" oninput={e => changeHealing(i, e.currentTarget.value)} />
    </label>
    {#if result?.faces.length}
      <small aria-live="polite">{result.faces.join(' + ')} = <b>+{result.healing}</b></small>
    {/if}
    {#if !rows[i]?.linked && left}
      <label class="dice">{t('dnd.rest.usedDice')}
        <input type="text" inputmode="numeric" disabled={busy} placeholder="0" bind:value={counts[i]} />
      </label>
    {/if}
  {/if}
{/snippet}

<div class="actions">
  {#if hero && individual}
    <span>{t('dnd.rest.dice')} {individual.left}/{individual.total}</span>
    <button class="btn" onclick={() => open('short')}><Coffee size={15}/>{t('dnd.rest.short')}</button>
    <button class="btn" onclick={() => open('long')}><Moon size={15}/>{t('dnd.sh.longRest')}</button>
  {:else}
    <button class="btn" onclick={() => open('short')}><Moon size={15}/>{t('dnd.rest.party')}</button>
  {/if}
  {#if done}<small role="status">{t('dnd.rest.done')}</small>{/if}
</div>
<dialog bind:this={dialog} oncancel={e => { if (busy) e.preventDefault(); }}>
  {#if reports.length}
    <h3>{t('dnd.rest.report')}</h3>
    {#each reports as report}
      <section>
        <strong>{report.name}</strong>
        {#if !report.lines.length}<small>{t('dnd.rest.noChanges')}</small>{/if}
        {#each report.lines as line}
          <div class="line"><span>{line.label}</span>
            <b class:attention={!['local', 'saved', 'unchanged'].includes(line.status)}>
              {line.status === 'local' ? t('dnd.rest.done') : line.status === 'manual' ? t('dnd.rest.manualLss') :
                line.status === 'skipped' ? t('dnd.rest.skipped') : t(`dnd.room.${line.status}`)}
            </b>
          </div>
        {/each}
      </section>
    {/each}
    <footer><button class="btn" onclick={() => dialog?.close()}>{t('dnd.room.close')}</button></footer>
  {:else}
  <h3>{hero ? hero.card.name : t('dnd.rest.party')}</h3>
  <div class="actions">
    {#each ['short', 'long'] as option}
      <button class="btn" class:primary={kind === option} aria-pressed={kind === option} disabled={busy}
        onclick={() => switchRest(option === 'short' ? 'short' : 'long')}>{t(option === 'short' ? 'dnd.rest.short' : 'dnd.sh.longRest')}</button>
    {/each}
  </div>
  <p>{t(kind === 'short' ? 'dnd.rest.shortHint' : 'dnd.rest.longHint')}</p>
  {#if !busy && !failed && !rows.length}<p>{t('dnd.rest.empty')}</p>{/if}
  {#each rows as row, i}
    {@const remote = remotePlans[i]}
    {@const p = plans[i]}
    {@const available = p ?? remote}
    <section>
      <label>
        {#if !hero}<input type="checkbox" disabled={busy || !available || available.blocked} checked={!!available && !available.blocked && checked[i]} onchange={e => checked[i] = e.currentTarget.checked} />{/if}
        <strong>{row.card.name}{row.linked ? ' · LSS' : ''}</strong>
      </label>
      {#if !available}<small>{t(row.linked ? 'dnd.rest.linked' : 'dnd.rest.skip')}</small>
      {:else if available.blocked}<small>{t('dnd.rest.zero')}</small>
      {:else if checked[i] && remote}
        {@const pick = choices[i]!}
        {@render healing(i, remote.left)}
        {#if kind === 'short' && remote.member.details?.hitDice}
          <small>{t('dnd.rest.dice')} · {remote.left}</small>
        {/if}
        {#if remote.valid}
          <div class="preview">
            <span>{t('dnd.sh.hp')} {remote.hp.current} → <b>{remote.hp.current + remote.heal}/{remote.hp.max}</b></span>
            {#if kind === 'long' && remote.hp.temp}<span>{t('dnd.room.temp')} {remote.hp.temp} → 0</span>{/if}
          </div>
        {:else}<small role="alert">{t(results[i] ? 'dnd.rest.badTotal' : 'dnd.rest.invalid', { count: remote.left, max: remote.sides })}</small>{/if}
        {#if kind === 'long' && remote.member.details?.exhaustion}
          <label><input type="checkbox" disabled={busy} bind:checked={pick.exhaustion} />{t('dnd.cond.exhaustion')} −1</label>
        {/if}
        {#if remote.resources.length}
          <small>{t('dnd.rest.choose')}</small>
          {#each remote.resources as r, j}
            <label><input type="checkbox" disabled={busy} value={String(j)} bind:group={pick.resources} />{r.name} · {r.current} → {r.max}</label>
          {/each}
        {/if}
        {#if remote.valid}
          {#each remote.steps.filter(step => step.command === undefined) as step}
            <small class="attention">{t('dnd.rest.manualLss')} · {step.label}</small>
          {/each}
          {#if !remote.steps.length}<small>{t('dnd.rest.noChanges')}</small>{/if}
        {/if}
      {:else if checked[i] && p && row.hp}
        {@render healing(i, p.dice.left)}
        {#if p.result}
          <div class="preview">
            <span>{t('dnd.sh.hp')} {row.hp.current} → <b>{p.result.hp.current}/{row.hp.max}</b></span>
            <span>{t('dnd.rest.dice')} {p.dice.left} → <b>{p.left}/{p.dice.total}</b></span>
            {#if p.slots}<span>{t('dnd.rest.slots')} +{p.slots}</span>{/if}
            {#if row.hp.temp && kind === 'long'}<span>{t('dnd.room.temp')} {row.hp.temp} → 0</span>{/if}
          </div>
          {#if p.restored?.length}<small>{t('dnd.rest.recovery')} · {p.restored.map(f => f.name).join(', ')}</small>{/if}
        {:else}<small role="alert">{t(results[i] ? 'dnd.rest.badTotal' : 'dnd.rest.invalid', { count: p.dice.left, max: p.dice.sides })}</small>{/if}
      {/if}
    </section>
  {/each}
  {#if progress}<small role="status">{progress} · {t('dnd.room.pending')}</small>{/if}
  {#if failed}<small role="alert">{t('dnd.rest.failed')}</small>{/if}
  <footer>
    <button class="btn" disabled={busy} onclick={() => dialog?.close()}>{t('dnd.room.cancel')}</button>
    <button class="btn primary" disabled={!ready || busy || failed} onclick={apply}>{t('dnd.rest.apply')}{hero ? '' : ' · ' + selected.length}</button>
  </footer>
  {/if}
</dialog>

<style>
  .line { display: flex; justify-content: space-between; gap: 12px; margin-top: 6px; }
  .line b { text-align: right; }
  .attention { color: var(--text-normal); font-weight: 600; }
  section small, section label { margin-top: 6px; }
  .actions, footer, .preview, label { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
  .actions { font-size: 13px; }
  .actions span { margin-right: auto; }
  dialog { width: min(460px, 92vw); max-height: 85vh; box-sizing: border-box; padding: 0 16px; border-radius: var(--radius-m); border: 1px solid var(--border); background: var(--bg-secondary); color: var(--text-normal); font-size: 14px; }
  dialog::backdrop { background: rgb(0 0 0 / 55%); }
  p, small { color: var(--text-muted); line-height: 1.45; }
  small { display: block; }
  [role="alert"] { color: var(--danger); }
  section { border-top: 1px solid var(--border); padding: 12px 0; overflow-wrap: anywhere; }
  .dice, .preview { margin-top: 10px; }
  .dice input { flex: 1; min-width: 105px; }
  .preview { gap: 6px 16px; font-variant-numeric: tabular-nums; }
  b { color: var(--accent); }
  footer { justify-content: flex-end; padding: 12px 0; position: sticky; bottom: 0; background: var(--bg-secondary); }
  @media (pointer: coarse), (max-width: 560px) {
    .btn, input[type="text"] { min-height: 44px; }
    input[type="text"] { font-size: 16px; }
    .actions span { flex-basis: 100%; }
  }
</style>
