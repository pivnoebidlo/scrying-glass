<!-- Лист персонажа D&D 5e для мастера: шапка с главным и вкладки, как в Long Story Short. -->
<script lang="ts">
  import SheetFrame from '../SheetFrame.svelte';
  import { hotkeyLabel } from '../../shared/hotkeys';
  import { t } from '../../renderer/lib/i18n.svelte';
  import { labels } from '../../shared/i18n';
  import type { Card } from '../../shared/cards';
  import { markdown } from '../../renderer/lib/markdown';
  import { spellLinks } from '../../renderer/lib/namelinks';
  import { modeOf, rolls, rollHint } from '../../renderer/lib/rolls.svelte';
  import { conditionEntry } from './conditions';
  import Inspiration from './Inspiration.svelte';
  import Rest from './Rest.svelte';
  import LocalHealth from './LocalHealth.svelte';
  import { sheetHost, sheetRef } from '../../renderer/lib/sheetusage.svelte';
  import CoinWallet from './CoinWallet.svelte';
  import { sheetInventory } from '..';
  import Inventory from '../../renderer/lib/Inventory.svelte';
  import { parseBonus, parseDice } from '../../shared/dice';
  import { usedAfter } from '../../shared/players';
  import { ABILITIES, dict, mod, signed, sizeText, SKILL_ABILITY } from './stats';
  import {
    characterInitiative, characterPb, saveBonus, skillBonus, slotKey, totalLevel, type CharacterText, type Dnd5eCharacter,
    CHARACTER_TEXTS,
  } from './character';

  import { indexSheet, type SheetLink } from '../../renderer/lib/sheetnav.svelte';
  import type { RoomDetails } from '../../shared/lssRoom';
  import { phoneSpellLevels } from './phoneSpells';
  import { linkedName, onNameIndex } from '../../shared/nameindex';
  import { peekEntry } from '../../renderer/lib/entry/peek.svelte';
  import { BookOpen, Minus, Plus } from '@lucide/svelte';
  import Features from './Features.svelte';
  import { featureGroups, type ResourceControls } from './features';
  import PhoneActions from './PhoneActions.svelte';
  import type { PhoneSheet } from '../../shared/players';
  let { card, live, adventure, inspirationMember, localStats, resourceControls, gmActions, gmHp, waiting }: { adventure?: string; inspirationMember?: import('../../shared/lssRoom').RoomMember; waiting?: boolean; gmActions?: import('svelte').Snippet; gmHp?: boolean; resourceControls?: ResourceControls; card: Card<Dnd5eCharacter>; localStats?: Dnd5eCharacter; live?: Pick<PhoneSheet, 'current' | 'temp' | 'controls'> & { details?: PhoneSheet['details'] } } = $props();

  const c = $derived(card.stats);
  const hostOf = sheetHost();
  const refOf = sheetRef();
  const ref = $derived(refOf?.());
  const base = $derived(localStats ?? c);
  const remote = $derived(inspirationMember?.details);
  const sourceLabel = (supplied: boolean, calculated = false) => t(supplied ? 'dnd.access.remote' : calculated ? 'dnd.access.derived' : 'dnd.access.copy');
  const origin = (supplied: boolean, calculated = false) => inspirationMember ? ' · ' + sourceLabel(supplied, calculated) : '';
  const gm = $derived(!!ref && ref.scope !== 'srd' && !hostOf()?.view && !hostOf()?.player);
  const local = $derived(gm && !live && !waiting);
  const health = $derived(!live && !waiting && !hostOf()?.view && (local || hostOf()?.player)
    ? hostOf()?.health?.(ref ?? null, base.hpMax) : undefined);
  type Field = typeof ABILITIES[number] | 'hpMax' | 'speed' | 'ac';
  let edit = $state<{ field: Field; value?: number; original: number; label: string }>();
  let spellEdit = $state<{ level: string; text: string; original: string }>();
  async function saveSpells() {
    if (!local || !ref || !spellEdit || saving || !base.spellcasting) return;
    const { level, text, original } = spellEdit;
    const sc = base.spellcasting;
    if ((sc.spells[level] ?? '') !== original) { failed = true; return; }
    saving = true;
    try {
      const spells = { ...sc.spells, [level]: text.trim() };
      failed = !(await window.api.updateSheetStats({ ...ref }, base, { ...base, spellcasting: { ...sc, spells } }));
      if (!failed) spellEdit = undefined;
    } catch { failed = true; }
    finally { saving = false; }
  }
  let saving = $state(false);
  let failed = $state(false);
  function open(field: Field, value: number, label: string) {
    failed = false;
    edit = { field, value, original: value, label };
  }
  async function saveNumber() {
    if (!local || !ref || !edit || saving || edit.value == null || !Number.isSafeInteger(edit.value)) return;
    const { field, value, original } = edit;
    const stat = field === 'ac' || field === 'speed' || field === 'hpMax';
    if ((stat ? base[field] : base.abilities[field]) !== original) { failed = true; return; }
    saving = true;
    try {
      const next = stat ? { ...base, [field]: value } : { ...base, abilities: { ...base.abilities, [field]: value } };
      failed = !(await window.api.updateSheetStats({ ...ref }, base, next));
      if (!failed) edit = undefined;
    } catch { failed = true; }
    finally { saving = false; }
  }
  const lb = $derived(dict(card.lang));
  const pb = $derived(characterPb(c));

  const check = (e: MouseEvent, what: string, bonus: number) => rolls.check(card.name, what, bonus, modeOf(e));

  type Tab = 'stats' | 'combat' | 'spells' | 'features' | 'equipment' | 'person' | 'notes';
  let tab = $state<Tab>('stats');

  let focus = $state<{ key: string }>();
  const groups = $derived(featureGroups(c, {
    class: t('dnd.feature.class'), species: t('dnd.feature.species'), other: t('dnd.feature.other'),
    features: t('dnd.text.features'), traits: t('dnd.text.traits'), proficiencies: t('dnd.text.proficiencies'),
  }));
  const resources = $derived(live?.details?.resources ?? []);
  const has = (k: CharacterText) => !!c.text[k]?.trim();
  const tabs = $derived(
    (
      [
        ['stats', t('dnd.sh.stats'), true],
        ['combat', t('dnd.attacks'), c.attacks.length > 0 || has('attacks')],
        ['spells', t('dnd.spells'), !!c.spellcasting],
        ['features', t(resources.length ? 'dnd.sh.featuresResources' : 'dnd.sh.features'), gm || groups.length > 0 || resources.length > 0],
        ['equipment', t('dnd.sh.equipment'), true],
        ['person', t('dnd.sh.person'), ['personality', 'ideals', 'bonds', 'flaws', 'appearance', 'background', 'allies'].some((k) => has(k as CharacterText)) || !!c.details],
        ['notes', t('dnd.sh.notes'), has('quests') || !!c.notes?.length],
      ] as [Tab, string, boolean][]
    ).filter(([, , show]) => show)
  );

  const classes = $derived(c.classes.map((x) => `${x.name}${x.subclass ? ` (${x.subclass})` : ''} ${x.level}`).join(' / '));
  const skills = $derived(
    Object.entries(SKILL_ABILITY)
      .map(([k, a]) => ({ key: k, name: lb.skills[k] ?? k, ability: a, level: c.skills[k] ?? 0, bonus: live?.details?.skills[k]?.modifier ?? skillBonus(c, k, a) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  );
  const passive = (skill: string) => live?.details?.passives[skill] ?? (10 + skillBonus(c, skill, SKILL_ABILITY[skill]!));
  const modifier = (a: typeof ABILITIES[number]) => live?.details?.modifiers?.[a] ?? mod(c.abilities[a]);
  const save = (a: typeof ABILITIES[number]) => live?.details?.saves[a] ?? saveBonus(c, a);

  const spellDc = $derived(c.spellcasting ? (c.spellcasting.dc ?? 8 + pb + mod(c.abilities[c.spellcasting.ability])) : 0);
  const spellAttack = $derived(c.spellcasting ? (c.spellcasting.attack ?? pb + mod(c.abilities[c.spellcasting.ability])) : 0);
  const spellLevels = $derived(
    c.spellcasting
      ? [...new Set([...Object.keys(c.spellcasting.spells), ...(live ? (live.details?.slots ?? []).map(s => String(s.level)) : Object.keys(c.spellcasting.slots))])].sort((a, b) => Number(a) - Number(b))
      : []
  );

  // Spent slots: more than there are now (a lower level) count as all spent until a rest.
  const host = $derived(live ? undefined : hostOf());
  const phoneSubmit = $derived(hostOf()?.player ? hostOf()?.lss : undefined);
  const phone = $derived(hostOf()?.player);
  let indexVersion = $state(0);
  $effect(() => { if (phone) return onNameIndex(() => indexVersion++); });
  const phoneLevels = $derived.by(() => {
    if (!phone || !c.spellcasting) return [];
    void indexVersion;
    return phoneSpellLevels(c.spellcasting, !!live, live?.details).map(row => ({
      ...row, entries: row.names.map(name => ({ name, entry: linkedName(name) })),
    }));
  });
  const levelTitle = (lvl: string) => lvl === '0' ? t('dnd.cantrips') : t('dnd.levelN', { n: lvl });
  const featureControls = $derived.by((): ResourceControls | undefined => {
    const controls = live?.controls;
    const submit = phoneSubmit;
    if (!phone) return resourceControls;
    if (!controls || !submit || hostOf()?.view) return;
    return {
      busy: controls.busy, actions: controls.actions,
      ids: resources.map((_, i) => controls.counters.includes(i) ? String(i) : undefined),
      send: command => submit(controls.nonce, command),
    };
  });
  const inlineHp = $derived(hostOf()?.hpInHeader || !!gmHp || !!health || !!(phoneSubmit && live?.details && (live.controls?.damage || live.controls?.heal)));
  const spent = $derived(host?.used(card) ?? {});
  const usedOf = (lvl: string) => Math.min(spent[slotKey(lvl)] ?? 0, c.spellcasting?.slots[lvl] ?? 0);
  const useSlot = (lvl: string, box: number) => host?.set(card, slotKey(lvl), usedAfter(usedOf(lvl), box));
  const DETAILS: Record<string, string> = labels(['age', 'height', 'weight', 'eyes', 'skin', 'hair'], 'dnd.detail');
  const TEXT_TITLES = labels<CharacterText>(CHARACTER_TEXTS, 'dnd.text');
  const PERSON: CharacterText[] = ['personality', 'ideals', 'bonds', 'flaws', 'appearance', 'background', 'allies'];

  indexSheet(() => {
    const links: SheetLink[] = [{ label: t('dnd.ce.abilitiesSaves'), target: 'abilities' }];
    for (const a of ABILITIES) {
      const ability = t(`dnd.ability.${a}`);
      links.push({ label: ability, keywords: lb.abilities[a], value: signed(modifier(a)), target: 'abilities', detail: true },
        { label: t('dnd.saveOf', { ability }), keywords: lb.abilities[a], value: signed(save(a)), target: 'abilities', detail: true });
    }
    for (const [id, title] of tabs) {
      const activate = () => { tab = id; };
      links.push({ label: id === 'stats' ? t('dnd.skills') : title, target: 'tabs', activate });
      if (id === 'stats') for (const s of skills)
        links.push({ label: s.name, value: signed(s.bonus), target: s.key, activate, detail: true });
      if (id === 'combat') c.attacks.forEach((attack, i) => {
        links.push({ label: attack.name, value: [attack.bonus, attack.damage].filter(Boolean).join(' · '),
          target: 'attack-' + i, activate, detail: true });
      });
      if (id === 'features') {
        const jump = (key: string) => () => { tab = 'features'; focus = { key }; };
        for (const group of groups) for (const row of group.rows) links.push({
          label: row.name, value: group.title, keywords: row.description, target: row.key,
          activate: jump(row.key), detail: true,
        });
        resources.forEach((r, i) => links.push({
          label: r.name, value: String(r.current) + (r.max == null ? '' : '/' + r.max), target: 'resource-' + i,
          activate: jump('resource-' + i), detail: true,
        }));
      }
      if (id === 'equipment') {
        links.push({ label: t('dnd.ce.coins'), target: 'coins', activate, detail: true });
        links.push({ label: t('pack.bag'), target: 'bag', activate, detail: true });
        for (const item of sheetInventory(card)) links.push({
          label: item.name, value: '×' + item.quantity, target: 'item-' + item.id, activate, detail: true,
          itemId: hostOf()?.itemEntries?.includes(item.id) ? item.id : undefined,
        });
      }
      if (id === 'spells') for (const row of phoneLevels) {
        const level = levelTitle(row.level);
        const jump = { target: 'level-' + row.level, activate, detail: true };
        links.push({ ...jump, label: level });
        for (const { name, entry } of row.entries)
          links.push({ ...jump, label: name, value: level, entry });
      }
    }
    return links;
  });
</script>

{#snippet linkedSlots(slots: NonNullable<RoomDetails['slots']>)}
  {#each slots as slot}
    {@const used = slot.filled}
    {@const known = used != null && Number.isInteger(used) && used >= 0 && used <= slot.amount}
    {@const label = levelTitle(String(slot.level)) + ' · ' + (slot.pact ? t('dnd.room.pact') + ' · ' : '') +
      (known ? t('dnd.sh.slotsLeft', { left: slot.amount - used, n: slot.amount }) : t('dnd.sh.unknownSlots', { n: slot.amount }))}
    <span class="linked-slots" role="img" aria-label={label} title={label}>
      {#if slot.pact}<span>{t('dnd.room.pact')}</span>{/if}
      {#if known}
        {#each Array(slot.amount) as _, i}
          <span class="slot-dot" class:spent={i < used}></span>
        {/each}
      {:else}
        <span>— / {slot.amount}</span>
      {/if}
    </span>
  {/each}
{/snippet}

{#snippet source(supplied: boolean, calculated = false)}
  {#if inspirationMember}
    <small class="source" class:remote={supplied} title={sourceLabel(supplied, calculated)}>{supplied ? 'LSS' : 'SG'}</small>
  {/if}
{/snippet}

<SheetFrame name={card.name} system={card.system}>
  <p class="meta">
    {[classes, c.race, c.background, c.alignment, c.size ? sizeText({ size: [c.size] } as never, 'ru') : ''].filter(Boolean).join(' · ')}
    {#if c.player}<span class="faint">{t('dnd.sh.player', { name: c.player })}</span>{/if}
    {#if c.xp !== undefined}<span class="faint">{t('dnd.sh.xp', { n: c.xp })}</span>{/if}
  </p>

  <div class="vitals" class:compact={inlineHp && !c.inspiration}>
    <div class="vital">{@render number('ac', c.ac, t('dnd.ac'))}<span class="l">{t('dnd.ac')} {@render source(inspirationMember?.ac != null)}</span></div>
    {#if !inlineHp}
      <div class="vital">{#if local}{@render number('hpMax', c.hpMax, t('dnd.ce.maxHp'))}{:else}<span class="v">{#if inspirationMember?.current != null && inspirationMember.max == null}{inspirationMember.current}{:else}{live?.current != null ? live.current + '/' : ''}{c.hpMax}{/if}{live?.temp ? ' +' + live.temp : ''}</span>{/if}<span class="l">{t(local || (inspirationMember && inspirationMember.current == null) ? 'dnd.ce.maxHp' : 'dnd.sh.hp')}{live && !inspirationMember ? ' · LSS' : ''}{@render source(inspirationMember?.max != null || inspirationMember?.current != null)}{c.hitDie ? ` · ${totalLevel(c)}×${c.hitDie.replace(/^\d+/, '')}` : ''}</span></div>
    {/if}
    <div class="vital"><button class="v roll" title={t('dnd.rollInit', { hint: rollHint() })} onclick={(e) => check(e, t('dnd.initiative'), characterInitiative(c))}>{signed(characterInitiative(c))}</button><span class="l">{t('dnd.sh.initiative')} {@render source(remote?.initiative != null, base.initiative == null)}</span></div>
    <div class="vital">{@render number('speed', c.speed, t('dnd.sh.speed'))}<span class="l">{t('dnd.sh.speed')} {@render source(remote?.speed != null)}</span></div>
    <div class="vital"><span class="v">{signed(pb)}</span><span class="l">{t('dnd.sh.pb')} {@render source(false, base.pb == null)}</span></div>
    {#if gm && !waiting && (local || inspirationMember)}
      <Inspiration sheet {ref} {adventure} stats={base} member={inspirationMember} name={card.name} />
    {:else if c.inspiration}<div class="vital insp"><span class="v">★</span><span class="l">{t('dnd.sh.inspiration')}</span></div>{/if}
  </div>

  {#if health}
    {#key card.id}
      <LocalHealth name={card.name} {health} editMax={local ? () => open('hpMax', base.hpMax, t('dnd.ce.maxHp')) : undefined} />
      <div class="rest"><Rest hero={{ card, ref, health, usage: spent }} /></div>
    {/key}
  {/if}
  {@render gmActions?.()}
  {#if live?.details && !gmActions}
    {@const submit = phoneSubmit}
    {#if submit && live.controls && (live.controls.damage || live.controls.heal || live.controls.actions.some(a => !a.startsWith('resource.')))}
      <PhoneActions name={card.name} current={live.current} temp={live.temp} max={c.hpMax}
        controls={live.controls} details={live.details} {submit} />
    {:else}
      {#if submit && live.controls && !live.controls.actions.length}<p>{t('pl.page.lssClosed')}</p>{/if}
      <div class="room-values">
        {#each live.details.conditions ?? [] as condition}
          <button class="btn" onclick={() => peekEntry(conditionEntry(t(`dnd.cond.${condition.id}`)))}>{t(`dnd.cond.${condition.id}`)}</button>
        {/each}
        {#if live.details.exhaustion}<button class="btn" onclick={() => peekEntry(conditionEntry(t('dnd.cond.exhaustion')))}>{t('dnd.cond.exhaustion')} · {live.details.exhaustion}/6</button>{/if}
      </div>
    {/if}
  {/if}

  <div class="abilities" data-jump="abilities">
    {#each ABILITIES as a (a)}
      <div class="ability">
        <span class="abbr">{lb.abilities[a]} {@render source(remote?.scores[a] != null)}</span>
        <button class="mod roll" title="{t('dnd.check', { ability: lb.abilities[a] })}. {rollHint()}{origin(remote?.modifiers?.[a] != null, true)}" onclick={(e) => check(e, t('dnd.check', { ability: lb.abilities[a] }), modifier(a))}>{signed(modifier(a))}</button>
        {@render number(a, c.abilities[a], lb.abilities[a], true)}
        <button class="save roll" class:prof={c.saves.includes(a)} title="{t('dnd.saveOf', { ability: lb.abilities[a] })}. {rollHint()}{origin(remote?.saves[a] != null, true)}" onclick={(e) => check(e, t('dnd.saveOf', { ability: lb.abilities[a] }), save(a))}>{t('dnd.sh.save', { n: signed(save(a)) })}</button>
      </div>
    {/each}
  </div>

  {#if edit && local}
    <form class="quick" onsubmit={event => { event.preventDefault(); void saveNumber(); }}>
      <label>{edit.label} <input type="number" required min={edit.field === 'ac' || edit.field === 'speed' ? 0 : 1}
        step="1" bind:value={edit.value} /></label>
      <button class="btn primary" disabled={saving}>{t('best.save')}</button>
      <button type="button" class="btn" disabled={saving} onclick={() => edit = undefined}>{t('dnd.room.cancel')}</button>
      {#if failed}<small role="alert">{t('dnd.sh.failed')}</small>{/if}
    </form>
  {/if}
  <nav class="tabs" data-jump="tabs">
    {#each tabs as [id, title] (id)}
      <button class:active={tab === id} onclick={() => (tab = id)}>{title}</button>
    {/each}
  </nav>

  {#if inspirationMember && (tab === 'notes' || tab === 'person')}<p class="faint">{t('dnd.access.copy')}</p>{/if}
  {#if tab === 'stats'}
    <div class="cols">
      <ul class="skills">
        {#each skills as s (s.key)}
          <li data-jump={s.key} class:prof={s.level > 0}>
            <span class="dot" class:expert={s.level === 2} title={s.level === 2 ? t('dnd.expertise') : s.level ? t('dnd.proficiency') : ''}></span>
            <span class="sname">{s.name}</span>
            <span class="faint ab">{lb.abilities[s.ability]}</span>
            <button class="sb roll" title="{s.name}. {rollHint()}{origin(remote?.skills[s.key]?.modifier != null, true)}" onclick={(e) => check(e, s.name, s.bonus)}>{signed(s.bonus)}</button>
          </li>
        {/each}
      </ul>
      <div>
        <dl class="passive">
          <div><dt>{t('dnd.sh.passivePerception')}</dt><dd>{passive('perception')}</dd></div>
          <div><dt>{t('dnd.sh.passiveInsight')}</dt><dd>{passive('insight')}</dd></div>
          <div><dt>{t('dnd.sh.passiveInvestigation')}</dt><dd>{passive('investigation')}</dd></div>
        </dl>
        {#if has('proficiencies')}
          <h4>{TEXT_TITLES.proficiencies}</h4>
          <div class="text">{@html markdown(c.text.proficiencies!)}</div>
        {/if}
      </div>
    </div>
  {:else if tab === 'combat'}
    {#if c.attacks.length}
      <table class="attacks">
        {#if inspirationMember}<caption>{t(remote?.attacks ? 'dnd.access.remote' : 'dnd.access.copy')}</caption>{/if}
        <thead><tr><th>{t('dnd.sh.attack')}</th><th>{t('dnd.sh.bonus')}</th><th>{t('dnd.sh.damage')}</th></tr></thead>
        <tbody>
          {#each c.attacks as a, i (i)}
            {@const bonus = parseBonus(a.bonus)}
            {@const dmg = parseDice(a.damage)}
            <tr data-jump={'attack-' + i}>
              <td>{a.name}{#if a.notes}<div class="faint small">{a.notes}</div>{/if}</td>
              <td>
                {#if bonus !== null}
                  <button class="roll" title={t('dnd.attackHint', { hint: rollHint() })} onclick={(e) => rolls.attack(card.name, a.name, bonus, dmg ? [a.damage] : [], modeOf(e))}>{a.bonus}</button>
                {:else}{a.bonus}{/if}
              </td>
              <td>
                {#if dmg}
                  <button class="roll" title={t('dnd.damageHint', { keys: hotkeyLabel('critical') })} onclick={(e) => rolls.damage(card.name, a.name, a.damage, e.shiftKey)}>{a.damage}</button>
                {:else}{a.damage}{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {#if has('attacks')}<div class="text">{@html markdown(c.text.attacks!)}</div>{/if}
  {:else if tab === 'spells' && c.spellcasting}
    <div class="vitals small-vitals">
      {#if !live}<div class="vital"><span class="v">{lb.abilities[c.spellcasting.ability]}</span><span class="l">{t('dnd.sh.ability')}</span></div>{/if}
      <div class="vital"><span class="v">{spellDc}</span><span class="l">{t('dnd.sh.dc')} {@render source(remote?.dc != null, base.spellcasting?.dc == null)}</span></div>
      <div class="vital"><button class="v roll" title={t('dnd.spellAttackHint', { hint: rollHint() })} onclick={(e) => check(e, t('dnd.spellAttack'), spellAttack)}>{signed(spellAttack)}</button><span class="l">{t('dnd.sh.atk')} {@render source(remote?.spellAttack != null, base.spellcasting?.attack == null)}</span></div>
    </div>
    {#if live?.details?.spells}<p class="faint">{t('dnd.room.prepared')}</p>
    {:else if inspirationMember && base.spellcasting}<p class="faint">{t('dnd.access.localSpells')}</p>{/if}
    {#if live?.details?.slots?.length}<p class="faint">{t('dnd.sh.linkedSlots')}</p>{/if}
    {#if phone}
      {#each phoneLevels as row (row.level)}
        {@const lvl = row.level}
        {@const used = usedOf(lvl)}
        <section class="phone-level" data-jump={'level-' + lvl}>
          <h4 class="level-heading">{levelTitle(lvl)} {@render linkedSlots(row.slots)}</h4>
          {#if row.amount > 0}
            <div class="marks">
              {#if host?.count && !host.view}
                <button class="btn" aria-label={t('dnd.sh.spend', { n: lvl })} disabled={used >= row.amount}
                  onclick={() => host?.count?.(card, slotKey(lvl), row.amount, 1)}><Minus size={20}/></button>
              {/if}
              <strong aria-live="polite">{t('dnd.sh.slotsLeft', { left: row.amount - used, n: row.amount })}</strong>
              {#if host?.count && !host.view}
                <button class="btn" aria-label={t('dnd.sh.restore', { n: lvl })} disabled={!used}
                  onclick={() => host?.count?.(card, slotKey(lvl), row.amount, -1)}><Plus size={20}/></button>
              {/if}
            </div>
          {/if}
          {#if row.markdown}
            <div class="text spells" use:spellLinks={'text'}>{@html markdown(row.markdown)}</div>
          {:else}
            {#each row.entries as { name, entry }}
              {#if entry}
                <button class="spell-entry" onclick={() => peekEntry(entry)}>{name}<BookOpen size={17}/></button>
              {:else}
                <div class="spell-entry" use:spellLinks={'text'}>{name}</div>
              {/if}
            {/each}
          {/if}
        </section>
      {/each}
    {:else}
      {#each spellLevels as lvl (lvl)}
        <section class="spell-level" data-jump={'level-' + lvl}>
          <h4 class:level-heading={!!live}>
            {levelTitle(lvl)}
            {#if live}{@render linkedSlots(live.details?.slots?.filter(slot => String(slot.level) === lvl) ?? [])}{/if}
            {#if !live && c.spellcasting.slots[lvl]}<span class="slots">{#each Array(c.spellcasting.slots[lvl]) as _, i (i)}<button class="slot" class:used={i < usedOf(lvl)} disabled={!host || host.view} aria-label={t('dnd.sh.slotBox', { level: lvl, n: i + 1 })} onclick={() => useSlot(lvl, i)}></button>{/each} {t('dnd.sh.slotsLeft', { left: c.spellcasting.slots[lvl] - usedOf(lvl), n: c.spellcasting.slots[lvl] })}</span>{/if}
          </h4>
          {#if local && spellEdit?.level === lvl}
            <form class="quick" onsubmit={event => { event.preventDefault(); void saveSpells(); }}>
              <textarea rows="4" aria-label={t('dnd.spells') + ' · ' + levelTitle(lvl)} bind:value={spellEdit.text}></textarea>
              <button class="btn primary" disabled={saving}>{t('best.save')}</button>
              <button type="button" class="btn" disabled={saving} onclick={() => spellEdit = undefined}>{t('dnd.room.cancel')}</button>
              {#if failed}<small role="alert">{t('dnd.sh.failed')}</small>{/if}
            </form>
          {:else if local}
            <button class="btn" disabled={!!spellEdit} onclick={() => {
              const text = c.spellcasting?.spells[lvl] ?? '';
              failed = false;
              spellEdit = { level: lvl, text, original: text };
            }}>{t('best.edit')} · {levelTitle(lvl)}</button>
          {/if}
          {#if c.spellcasting.spells[lvl]}<div class="text spells" use:spellLinks={'text'}>{@html markdown(c.spellcasting.spells[lvl])}</div>{/if}
        </section>
      {/each}
    {/if}
  {:else if tab === 'features'}
    {#if inspirationMember}<p class="faint">{t(resources.length ? 'dnd.access.features' : 'dnd.access.local')}</p>{/if}
    {#key card.id}
      <Features {card} stats={base} editable={gm} {groups} {resources} controls={featureControls} {focus} />
    {/key}
  {:else if tab === 'equipment'}
    <CoinWallet stats={base} linked={!!live} lssCoins={live?.details?.coins} />
    <div data-jump="bag"><Inventory {card} /></div>
    {#if has('equipment')}<h4>{t('dnd.bag.notes')}</h4><div class="text">{@html markdown(c.text.equipment!)}</div>{/if}
  {:else if tab === 'person'}
    {#if c.details}
      <dl class="details">
        {#each Object.entries(c.details) as [k, v] (k)}<div><dt>{DETAILS[k] ?? k}</dt><dd>{v}</dd></div>{/each}
      </dl>
    {/if}
    {#each PERSON as k (k)}
      {#if has(k)}<h4>{TEXT_TITLES[k]}</h4><div class="text">{@html markdown(c.text[k]!)}</div>{/if}
    {/each}
  {:else if tab === 'notes'}
    {#if has('quests')}<h4>{TEXT_TITLES.quests}</h4><div class="text">{@html markdown(c.text.quests!)}</div>{/if}
    {#each c.notes ?? [] as n, i (i)}<h4>{n.title}</h4><div class="text">{@html markdown(n.text)}</div>{/each}
  {/if}
</SheetFrame>

{#snippet number(field: Field, value: number, label: string, score = false)}
  {#if local}
    <button class="value" class:v={!score} class:score aria-label={t('best.edit') + ' · ' + label + ' · ' + value}
      aria-expanded={edit?.field === field} onclick={() => open(field, value, label)}>{value}</button>
  {:else}
    <span class:v={!score} class:score class:faint={score}>{value}</span>
  {/if}
{/snippet}

<style>
  .source { font-size: 10px; color: var(--text-muted); letter-spacing: normal; font-weight: 500; }
  .source.remote { color: var(--accent); }
  .attacks caption { text-align: left; color: var(--text-muted); font-size: 12px; }
  .quick { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
  .quick textarea { width: 100%; }
  .quick input { width: 80px; }
  .value { background: transparent; color: var(--accent); border: none; border-bottom: 1px dotted currentColor; cursor: pointer; }
  .value:hover, .value[aria-expanded=true] { background: var(--accent-soft); }
  /* Число, по которому можно бросить: выглядит как текст, подсвечивается при наведении. */
  .roll {
    padding: 0 2px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .roll:hover {
    background: var(--accent);
    color: var(--on-accent);
  }
  .room-values:not(:empty) { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .room-values button { padding: 3px 8px; border-radius: var(--radius-s); background: var(--accent-soft); overflow-wrap: anywhere; }
  .meta {
    margin: 0 0 12px;
    color: var(--text-muted);
  }
  .vitals {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .vital {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 84px;
    padding: 6px 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-m);
    background: var(--bg-secondary);
  }
  .vital .v {
    font-size: 20px;
    font-weight: 600;
  }
  .vital .l {
    color: var(--text-faint);
    font-size: 11px;
  }
  .insp .v {
    color: var(--accent-hover);
  }
  .small-vitals .vital .v {
    font-size: 16px;
  }
  .abilities {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 14px;
  }
  .ability {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 6px 4px;
    border: 1px solid var(--border);
    border-radius: var(--radius-m);
  }
  .abbr {
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
  }
  .mod {
    font-size: 20px;
    font-weight: 600;
  }
  .score {
    font-size: 12px;
  }
  .save {
    margin-top: 2px;
    color: var(--text-faint);
    font-size: 11px;
  }
  .save.prof {
    color: var(--accent-hover);
    font-weight: 600;
  }
  .tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    margin-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    padding: 6px 12px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .tabs button.active {
    border-bottom-color: var(--accent);
    color: var(--text-normal);
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(240px, 300px) 1fr;
    gap: 24px;
  }
  .slot.used {
    background: var(--accent);
  }
  .slot:disabled {
    cursor: default;
  }
  /* A phone (renderer/player). */
  @media (max-width: 560px) {
    .cols {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .skills {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .skills li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 0;
    color: var(--text-muted);
  }
  .skills li.prof {
    color: var(--text-normal);
  }
  .dot {
    width: 8px;
    height: 8px;
    border: 1px solid var(--text-faint);
    border-radius: 50%;
  }
  .prof .dot {
    border-color: var(--accent);
    background: var(--accent);
  }
  .dot.expert {
    box-shadow: 0 0 0 2px var(--bg-primary), 0 0 0 3px var(--accent);
  }
  .sname {
    flex: 1;
  }
  .ab {
    font-size: 10px;
  }
  .sb {
    width: 32px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  dl {
    margin: 0 0 12px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 2px 0;
    border-bottom: 1px solid var(--border);
  }
  dt {
    color: var(--text-muted);
  }
  dd {
    margin: 0;
    font-weight: 600;
  }
  .details {
    max-width: 360px;
  }
  h4 {
    margin: 16px 0 6px;
    color: var(--accent-hover);
    font-size: 14px;
  }
  .text :global(p) {
    margin: 0 0 6px;
  }
  .text :global(ul) {
    margin: 0 0 6px;
    padding-left: 20px;
  }
  .spells :global(p) {
    margin: 0;
  }
  .level-heading, .linked-slots {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
  .linked-slots {
    gap: 4px;
    color: var(--text-muted);
    font-size: 13px;
    font-weight: 500;
  }
  .slot-dot {
    width: 14px;
    height: 14px;
    box-sizing: border-box;
    border-radius: 50%;
    border: 2px solid currentColor;
  }
  .slot-dot.spent {
    color: var(--accent-hover);
    background: currentColor;
  }
  .slots {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin-left: 10px;
    color: var(--text-faint);
    font-size: 11px;
    font-weight: 400;
  }
  .rest { margin: 0 0 14px; }
  .slot {
    width: 9px;
    height: 9px;
    padding: 0;
    border: 1px solid var(--accent);
    border-radius: 2px;
    background: none;
    cursor: pointer;
  }
  .attacks {
    width: 100%;
    margin-bottom: 12px;
    border-collapse: collapse;
  }
  .attacks th {
    padding: 4px 8px;
    color: var(--text-faint);
    font-size: 11px;
    font-weight: 500;
    text-align: left;
    text-transform: uppercase;
  }
  .attacks td {
    padding: 6px 8px;
    border-top: 1px solid var(--border);
  }
  .small {
    font-size: 11px;
  }
  /* Last: it has to outweigh .slot. */
  @media (pointer: coarse) {
    .slots {
      flex-wrap: wrap;
      gap: 8px;
      margin: 6px 0 0;
      font-size: 13px;
    }
    .slot {
      width: 26px;
      height: 26px;
      border-radius: 4px;
    }
  }
  .phone-level { margin-top: 16px; }
  .phone-level h4 { margin: 0 0 6px; }
  .marks, .spell-entry { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .marks { background: var(--accent-soft); padding: 6px 10px; border-radius: 8px; }
  .marks button { min-width: 44px; min-height: 44px; justify-content: center; }
  .spell-entry { width: 100%; padding: 8px; min-height: 44px; text-align: left; border-bottom: 1px solid var(--border); }
  div.spell-entry { display: block; min-height: 0; }
  button.spell-entry { background: transparent; color: var(--text-normal); border: 0; border-bottom: 1px solid var(--border); }
  button.spell-entry:active { background: var(--accent-soft); }
  .spell-entry :global(svg) { color: var(--accent-hover); flex-shrink: 0; }
</style>
