<!-- Панель меток поверх редактора карты: выбранная метка (название, цвет, видят ли игроки, заметка) или список
     всех меток карты. Заметку видит только мастер. -->
<script lang="ts">
  import { builtin, loadBuiltin } from '../../sounds/ui/builtin.svelte';
  import { builtinSoundOptions } from '../../../shared/sounds';
  import { trackName } from '../../../shared/vault';
  import { hint } from '../../../shared/hotkeys';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { ChevronLeft, Clapperboard, Play, Zap, Volume2, DoorOpen, Eye, EyeOff, Trash2, X } from '@lucide/svelte';
  import { scenesFor } from '../../scenes/types';
  import { activate, missing } from '../../scenes/apply';
  import { store, dispatch } from '../../../renderer/lib/store.svelte';
  import { ready } from '../triggers';
  import { mapName } from '../library';
  import { PIN_ICONS, type PinIcon } from '../icons';
  import { PIN_COLORS, type MapPin, type PinColor } from '../types';
  import PinZoneControls from './PinZoneControls.svelte';
  import PinCards from './PinCards.svelte';
  import PinIconSvg from './PinIconSvg.svelte';
  import { ui } from './ui.svelte';

  let {
    path,
    aspect,
    known,
    pins,
    pin,
    focusTitle = $bindable(),
    onfire,
    firing,
    onpick,
    onremove,
  }: {
    path: string;
    aspect: number;
    known: Set<string>;
    pins: MapPin[];
    pin: MapPin | null;
    focusTitle: boolean;
    onfire: (pin: MapPin) => void;
    firing: boolean;
    onpick: (p: MapPin) => void;
    onremove: (p: MapPin) => void;
  } = $props();

  const update = (p: MapPin, changes: Partial<Omit<MapPin, 'id'>>) => dispatch('maps', 'updatePin', { path, id: p.id, changes });

  loadBuiltin();
  const effects = $derived(builtinSoundOptions(builtin.sfx, trackName));
  const sounds = $derived(builtinSoundOptions(builtin.ambience, trackName));
  function setSound(p: MapPin, file: string) {
    update(p, { sound: file ? { radius: 5, volume: 0.7, ...p.sound, path: file, aspect } : null });
  }

  const exits = $derived(pin?.trigger ? [...known].flatMap(file =>
    (store.state.maps.maps[file]?.pins ?? []).flatMap((p, index) =>
      file === path && p.id === pin?.id ? [] : [{
        file, id: p.id, label: mapName(file) + ' · ' + (p.title || t('maps.untitled') + ' ' + (index + 1)),
      }])) : []);
  const destination = $derived(pin?.trigger?.destination);
  const target = $derived(exits.findIndex(p => p.file === destination?.path && p.id === destination.pinId));

  const scenes = $derived(scenesFor(store.state.scenes, store.state.adventures));
  const byId = $derived(new Map(scenes.map((sc) => [sc.id, sc])));
  const linked = $derived(pin?.sceneId ? byId.get(pin.sceneId) : undefined);
  const skipped = $derived(linked ? missing(store.state, linked) : []);
  let running = $state(false);
  let failed = $state(false);

  async function play(p: MapPin) {
    const scene = p.sceneId && byId.get(p.sceneId);
    if (!scene || running) return;
    running = true;
    failed = false;
    try {
      await activate(store.state, scene);
    } catch (error) {
      console.error(error);
      failed = true;
    } finally {
      running = false;
    }
  }

  // Только что поставленная метка: сразу печатать название.
  function autofocus(el: HTMLInputElement) {
    if (!focusTitle) return;
    focusTitle = false;
    el.focus();
  }

  function setColor(p: MapPin, color: PinColor) {
    ui.pinColor = color;
    update(p, { color });
  }

  function setIcon(p: MapPin, icon: PinIcon) {
    ui.pinIcon = icon;
    update(p, { icon });
  }

  function close() {
    ui.pin = null;
    ui.pinList = false;
  }

  const sorted = $derived([...pins].sort((a, b) => (a.title || '￿').localeCompare(b.title || '￿', 'ru', { numeric: true })));
</script>

<!-- Щелчки по панели не должны доходить до карты. -->
<div class="panel" role="presentation" onpointerdown={(e) => e.stopPropagation()}>
  {#if pin}
    {#key pin.id}
      <header>
        {#if ui.pinList}
          <button class="icon-btn" title={t('maps.backToPins')} onclick={() => (ui.pin = null)}><ChevronLeft size={15} /></button>
        {/if}
        <input
          class="title"
          type="text"
          value={pin.title}
          placeholder={t('maps.title')}
          use:autofocus
          onchange={(e) => update(pin, { title: e.currentTarget.value.trim() })}
          onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <button class="icon-btn" title={hint(t('app.close'), 'close')} onclick={close}><X size={15} /></button>
      </header>

      {#if destination && target >= 0 && ready(pin)}
        <button class="btn shown" disabled={firing || running} onclick={() => onfire(pin)}>
          <DoorOpen size={15} /> {t('maps.passage.go')} · {mapName(destination.path)}
        </button>
      {/if}

      <div class="scene">
        <label>
          <Clapperboard size={15} /> {t('maps.pinScene')}
          <select title={linked?.name} value={pin.sceneId ?? ''} onchange={(e) => update(pin, { sceneId: e.currentTarget.value || null, trigger: pin.trigger && { ...pin.trigger, scene: false } })}>
            <option value="">{t('maps.noScene')}</option>
            {#if pin.sceneId && !linked}
              <option value={pin.sceneId} disabled>{t('maps.sceneUnavailable')}</option>
            {/if}
            {#each scenes as sc (sc.id)}
              <option value={sc.id}>{sc.name}</option>
            {/each}
          </select>
        </label>
        {#if linked}
          <button class="btn shown primary launch" disabled={running} onclick={() => play(pin)}>
            <Play size={14} /> {linked.id === store.state.scenes.active ? t('maps.replayScene') : t('scenes.activate')}
          </button>
          {#if skipped.length}
            <small title={skipped.join('\n')}>{t('maps.sceneFilesMissing')}</small>
          {/if}
        {:else if !scenes.length}
          <small class="faint">{t('maps.saveSceneFirst')}</small>
        {/if}
      </div>

      <div class="scene sound">
        <label>
          <Volume2 size={15} /> {t('maps.pinSound')}
          <select disabled={!aspect} value={pin.sound?.path ?? ''} onchange={(e) => setSound(pin, e.currentTarget.value)}>
            <option value="">{t('maps.noSound')}</option>
            {#each sounds as option (option.id)}
              <option value={option.id}>{option.title}</option>
            {/each}
          </select>
        </label>
        {#if pin.sound}
          {@const sound = pin.sound}
          <PinZoneControls zone={sound} change={patch => update(pin, { sound: { ...sound, ...patch } })} />
          <label>
            {t('maps.soundVolume')}
            <input type="range" min="0" max="100" value={Math.round(sound.volume * 100)}
              oninput={(e) => update(pin, { sound: { ...sound, volume: e.currentTarget.valueAsNumber / 100 } })} />
            <output>{Math.round(sound.volume * 100)}%</output>
          </label>
          <small class="faint">{store.state.maps.current === path ? t('maps.listenerHint') : t('maps.soundOffMap')}</small>
        {/if}
      </div>

      <div class="scene sound trigger">
        <label>
          <Zap size={15} /> {t('maps.onEntry')}
          <select value={pin.trigger ? pin.trigger.repeat ? 'repeat' : 'once' : ''}
            onchange={(e) => update(pin, { trigger: e.currentTarget.value ? {
              radius: 2, scene: false, sfx: null, ...pin.trigger, repeat: e.currentTarget.value === 'repeat', spent: false,
            } : null })}>
            <option value="">{t('maps.triggerOff')}</option>
            <option value="once">{t('maps.triggerOnce')}</option>
            <option value="repeat">{t('maps.triggerRepeat')}</option>
          </select>
        </label>
        {#if pin.trigger}
          {@const tr = pin.trigger}
          <PinZoneControls zone={tr} change={patch => update(pin, { trigger: { ...tr, ...patch } })} />
          <label>
            {t('maps.triggerSound')}
            <select value={tr.sfx ?? ''} onchange={(e) => update(pin, { trigger: { ...tr, sfx: e.currentTarget.value || null } })}>
              <option value="">{t('maps.noSound')}</option>
              {#each effects as option (option.id)}
                <option value={option.id}>{option.title}</option>
              {/each}
            </select>
          </label>
          <label>
            {t('maps.teleport')}
            <select class="destination" value={destination ? String(target) : ''} title={exits[target]?.label}
              onchange={(e) => {
                const value = e.currentTarget.value;
                const exit = value ? exits[Number(value)] : null;
                update(pin, { trigger: { ...tr, scene: exit ? false : tr.scene,
                  destination: exit ? { path: exit.file, pinId: exit.id } : null } });
              }}>
              <option value="">{t('maps.noTeleport')}</option>
              {#if destination && target < 0}<option value="-1" disabled>{t('maps.noExit')}</option>{/if}
              {#each exits as exit, i}
                <option value={String(i)} title={exit.file}>{exit.label}</option>
              {/each}
            </select>
          </label>
          {#if destination}
            <label>
              <input type="checkbox" checked={!!tr.wholeParty}
                onchange={(e) => update(pin, { trigger: { ...tr, wholeParty: e.currentTarget.checked } })} />
              {t('maps.wholeParty')}
            </label>
            <small class="faint">{tr.wholeParty ? t('maps.wholePartyHint') : t('maps.singleHint')}</small>
          {/if}
          {#if destination || !exits.length}
            <small class="faint">{destination && target >= 0 ? t('maps.teleportHint') : t('maps.addExit')}</small>
          {/if}
          {#if !destination}
            <label title={linked?.name}>
              <input type="checkbox" checked={tr.scene} disabled={!linked}
                onchange={(e) => update(pin, { trigger: { ...tr, scene: e.currentTarget.checked } })} />
              {t('maps.triggerScene')}
            </label>
          {/if}
          {#if ready(pin) && !destination}
            <button class="btn shown" disabled={firing || running} onclick={() => onfire(pin)}><Zap size={14} /> {t('maps.fireNow')}</button>
          {/if}
          {#if tr.spent}
            <button class="btn shown" onclick={() => update(pin, { trigger: { ...tr, spent: false } })}>{t('maps.rearm')}</button>
          {:else if !destination}
            <small class="faint">{!tr.sfx && !(tr.scene && linked) ? t('maps.pickAction') : t('maps.triggerHint')}</small>
          {/if}
        {/if}
      </div>

      <div class="row">
        <div class="colors">
          {#each Object.entries(PIN_COLORS) as [c, v] (c)}
            <button class="color" class:active={pin.color === c} style:--c={v} title={t('maps.color')} aria-label={t('maps.color')} onclick={() => setColor(pin, c as PinColor)}></button>
          {/each}
        </div>
      </div>

      <div class="icons">
        {#each Object.entries(PIN_ICONS) as [id, ic] (id)}
          <button class="ic" class:active={(pin.icon ?? 'pin') === id} title={t(`maps.icon.${id as PinIcon}`)} aria-label={t(`maps.icon.${id as PinIcon}`)} onclick={() => setIcon(pin, id as PinIcon)}>
            <PinIconSvg icon={id as PinIcon} size={16} />
          </button>
        {/each}
      </div>

      {#if pin.area}
        {@const rects = pin.area}
        <button class="btn shown primary" onclick={() => dispatch('maps', 'addFog', { path, op: { mode: 'reveal', kind: 'rects', rects } })}><DoorOpen size={14} /> {t('maps.openRoom')}</button>
      {/if}
      <button class="btn shown" class:primary={!pin.shown && !pin.area} onclick={() => update(pin, { shown: !pin.shown })}>
        {#if pin.shown}<EyeOff size={14} /> {t('maps.hideFromPlayers')}{:else}<Eye size={14} /> {t('maps.showToPlayers')}{/if}
      </button>
      <div class="hint faint">
        {pin.shown ? t('maps.pinShown') : t('maps.pinHidden')}
      </div>

      <textarea
        rows="5"
        value={pin.note}
        placeholder={t('maps.noteForMe')}
        onchange={(e) => update(pin, { note: e.currentTarget.value })}
      ></textarea>

      <PinCards {path} {pin} />

      <footer>
        <span class="faint">{t('maps.dragPin')}</span>
        <button class="icon-btn" title={t('maps.deletePin')} onclick={() => onremove(pin)}><Trash2 size={15} /></button>
      </footer>
    {/key}
  {:else}
    <header>
      <div class="head">{t('maps.pins')}</div>
      <button class="icon-btn" title={t('maps.close')} onclick={close}><X size={15} /></button>
    </header>
    {#if sorted.length}
      <ul>
        {#each sorted as p (p.id)}
          <li>
            <button class="item" onclick={() => onpick(p)}>
              <span class="mark"><PinIconSvg icon={p.icon} size={14} color={PIN_COLORS[p.color]} /></span>
              <span class="name" class:faint={!p.title}>{p.title || t('maps.untitled')}</span>
              {#if p.note}<span class="note faint" title={p.note}>{p.note}</span>{/if}
            </button>
            {#if p.trigger}
              <button class="icon-btn" disabled={!ready(p) || firing || running} title={t('maps.fireNow')} aria-label={t('maps.fireNow')} onclick={() => onfire(p)}><Zap size={14} /></button>
            {/if}
            {#if p.sound}<span title={trackName(p.sound.path)}><Volume2 size={14} /></span>{/if}
            {#if p.sceneId && byId.has(p.sceneId)}
              {@const title = t('maps.playNamedScene', { name: byId.get(p.sceneId)!.name })}
              <button class="icon-btn launch" {title} aria-label={title} disabled={running} onclick={() => play(p)}><Play size={15} /></button>
            {/if}
            <button class="icon-btn" title={p.shown ? t('maps.pinShownToggle') : t('maps.pinHiddenToggle')} onclick={() => update(p, { shown: !p.shown })}>
              {#if p.shown}<Eye size={14} />{:else}<EyeOff size={14} />{/if}
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="faint empty">{t('maps.noPins')}</p>
    {/if}
  {/if}
  {#if failed}<small role="alert">{t('maps.sceneFailed')}</small>{/if}
</div>

<style>
  .panel {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(290px, calc(100% - 20px));
    max-height: calc(100% - 20px);
    box-sizing: border-box;
    overflow-y: auto;
    padding: 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-m, 8px);
    background: var(--bg-primary);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.4);
  }
  .panel > * {
    flex-shrink: 0;
  }
  .scene {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    padding: 8px 0;
    border-block: 1px solid var(--border);
  }
  .scene label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .sound {
    padding-top: 0;
    border-top: 0;
  }
  .sound output {
    min-width: 34px;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .sound input[type="range"],
  .scene select {
    min-width: 0;
    flex: 1;
    text-overflow: ellipsis;
  }
  header {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .head {
    flex: 1;
    font-weight: 600;
  }
  .title {
    flex: 1;
    min-width: 0;
    font-weight: 600;
  }
  .colors {
    display: flex;
    gap: 6px;
  }
  .color {
    width: 20px;
    height: 20px;
    padding: 0;
    border: 2px solid transparent;
    border-radius: 50%;
    background: var(--c);
    cursor: pointer;
  }
  .color.active {
    border-color: var(--text-normal);
  }
  .shown {
    justify-content: center;
  }
  .hint {
    margin-top: -4px;
    font-size: 12px;
  }
  textarea {
    width: 100%;
    resize: vertical;
    font: inherit;
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
  }
  ul {
    max-height: 60vh;
    overflow: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .item {
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex: 1;
    min-width: 0;
    padding: 5px 6px;
    border: 0;
    border-radius: var(--radius-s);
    background: none;
    color: var(--text-normal);
    text-align: left;
    cursor: pointer;
  }
  .item:hover {
    background: var(--bg-hover, var(--bg-active));
  }
  .mark {
    align-self: center;
    display: flex;
  }
  .icons {
    display: grid;
    grid-template-columns: repeat(9, 1fr);
    gap: 2px;
  }
  .ic {
    display: grid;
    place-items: center;
    height: 26px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-s);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .ic:hover {
    background: var(--bg-hover);
    color: var(--text-normal);
  }
  .ic.active {
    border-color: var(--accent);
    color: var(--text-normal);
  }
  .name {
    flex: none;
    max-width: 60%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .note {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 12px;
  }
  .empty {
    margin: 4px 0;
    font-size: 13px;
  }
</style>
