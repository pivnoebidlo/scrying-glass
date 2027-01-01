<!-- Редактор записки: слева текст и оформление, справа лист, как его увидят игроки. Сохраняется само
     (через полсекунды после правки); если записка у игроков, она обновляется у них тоже. -->
<script lang="ts">
  import { sharedHandout } from '../../handouts/reveal';
  import Lead from '../../../renderer/lib/Lead.svelte';
  import HelpTip from '../../../renderer/lib/HelpTip.svelte';
  import { hint, hotkeyLabel, matches } from '../../../shared/hotkeys';
  import { t } from '../../../renderer/lib/i18n.svelte';
  import { AlignCenter, AlignJustify, AlignLeft, ArrowUpToLine, ChevronLeft, Dices, Eraser, Eye, EyeOff, PenLine, Send, Trash2, TriangleAlert, Undo2 } from '@lucide/svelte';
  import { sendToTelegram, tgReady } from '../../telegram/ui/tg.svelte';
  import { onDestroy, untrack } from 'svelte';
  import NotePaper from '../../../renderer/lib/note/NotePaper.svelte';
  import Slider from '../../../renderer/lib/Slider.svelte';
  import { dispatch, store } from '../../../renderer/lib/store.svelte';
  import {
    REVEALS, type RevealKind, MARK_SIZE, NOTE_CREASES, NOTE_EDGES, NOTE_FONTS, NOTE_INKS, NOTE_MARKS, NOTE_PAPERS, NOTE_SHAPES, NOTE_TINTS, MAX_MARKS, MAX_STROKES, SEAL_TEXT_MAX,
    STROKE_WIDTHS, markTint, newMark, noteTitle,
    type Note, type NoteCrease, type NoteEdge, type NoteFont, type NoteInk, type NoteMarkKind, type NotePaper as Paper,
    type NoteShape, type NoteStroke, type NoteTint, type StrokeWidth,
  } from '../../../shared/notes';
  import { markDefs, markShape } from '../../../renderer/lib/note/marks';
  import { SEAL_EMBLEMS, type SealEmblem } from '../../../shared/emblems';
  import { ui } from './ui.svelte';
  import CopyToMenu from './CopyToMenu.svelte';
  import { notesFolder } from '../../../renderer/lib/note/notes.svelte';

  let { path }: { path: string } = $props();

  let note = $state<Note | null>(null);
  let missing = $state(false);
  let back = $state(false);
  const turned = $derived(note && back && note.interaction ? sharedHandout({ current: path, note, reveal: { id: 'preview', open: true } })?.note : null);
  let overflow = $state(false);
  let saved = $state(true);
  let title = $state(untrack(() => noteTitle(path)));

  // Записка читается один раз при открытии; дальше источник правды — редактор.
  window.api.readNote(untrack(() => path)).then((n) => {
    if (n) note = n;
    else missing = true;
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  let first = true;
  $effect(() => {
    const snap = note && $state.snapshot(note);
    if (!snap) return;
    if (first) {
      first = false;
      return;
    }
    saved = false;
    clearTimeout(timer);
    timer = setTimeout(() => save(snap as Note), 500);
  });

  let pending: Note | null = null;
  async function save(n: Note) {
    pending = n;
    const ok = await window.api.writeNote(path, n);
    if (pending === n) saved = ok;
    return ok;
  }

  // Ушли из редактора — несохранённое дописываем сразу.
  onDestroy(() => {
    clearTimeout(timer);
    if (note && !saved) window.api.writeNote(path, $state.snapshot(note) as Note);
  });

  async function rename() {
    const t = title.trim();
    if (!t || t === noteTitle(path)) return (title = noteTitle(path));
    const next = await window.api.renameNote(path, t);
    if (next) ui.note = next;
  }

  const shown = $derived(store.state.handouts.current === path);

  // The pending autosave may still contain the plain version of a newly sealed note.
  async function toggleShown() {
    if (!note) return;
    if (!shown && !saved) {
      clearTimeout(timer);
      if (!await save($state.snapshot(note) as Note)) return;
    }
    await dispatch('handouts', 'toggle', { path });
  }

  // Копия записки в папку раздатки другого приключения (или общую). В текущее — открываем копию.
  let status = $state('');
  async function copyTo(target: string | null) {
    if (!note) return;
    const app = store.state;
    const folder = notesFolder(app.vault.tree, { ...app.adventures, current: target });
    const copy = await window.api.createNote(folder, noteTitle(path), { ...$state.snapshot(note), seed: note.seed } as Note);
    if (!copy) return;
    if (target === app.adventures.current || app.adventures.current === null) ui.note = copy;
    else {
      status = t('tools.note.copyIn', { place: target ?? t('place.shared') });
      setTimeout(() => (status = ''), 4000);
    }
  }

  // Шрифты по группам для списка.
  const fontGroups = Object.entries(NOTE_FONTS).reduce<Record<string, [NoteFont, string][]>>((acc, [id, f]) => {
    (acc[f.group] ??= []).push([id as NoteFont, f.title]);
    return acc;
  }, {});

  // ---- Следы ----
  // Выбранный в палитре вид: щелчок по листу ставит такой след (пока вид не снят — Esc или ещё щелчок по нему).
  let tool = $state<NoteMarkKind | null>(null);
  let selected = $state<string | null>(null);
  const mark = $derived(note?.marks.find((m) => m.id === selected) ?? null);

  const markGroups = Object.entries(NOTE_MARKS).reduce<Record<string, NoteMarkKind[]>>((acc, [id, k]) => {
    (acc[k.group] ??= []).push(id as NoteMarkKind);
    return acc;
  }, {});
  // Значок вида в палитре — сам след в миниатюре.
  const icon = (kind: NoteMarkKind) => {
    const p = markShape({ ...newMark(kind, 0, 0), id: kind, seed: 7, angle: 0 }, 'pal', '#9c6a2e');
    return `<defs>${markDefs('pal')}</defs>${p.multiply}${p.normal}${p.top ?? ''}`;
  };

  function onpick(e: PointerEvent, id: string | null, x: number, y: number) {
    if (!note) return;
    if (tool) {
      if (note.marks.length >= MAX_MARKS) return;
      const m = newMark(tool, x, y);
      note.marks.push(m);
      selected = m.id;
      return;
    }
    selected = id;
    if (!id) return;
    // Перетаскивание: сдвиг в долях листа от точки нажатия.
    const box = (e.currentTarget as Element).closest('svg')!.getBoundingClientRect();
    const m = note.marks.find((x) => x.id === id)!;
    const start = { x: m.x, y: m.y, cx: e.clientX, cy: e.clientY };
    const move = (ev: PointerEvent) => {
      m.x = Math.min(1.1, Math.max(-0.1, start.x + (ev.clientX - start.cx) / box.width));
      m.y = Math.min(1.1, Math.max(-0.1, start.y + (ev.clientY - start.cy) / box.height));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // The parts of the editor: the text and the sheet, the pen, the marks. The pen draws while its part is open, marks are
  // placed while theirs is: leaving a part puts its tool down.
  const SECTIONS = ['text', 'pen', 'marks'] as const;
  let section = $state<(typeof SECTIONS)[number]>('text');
  $effect(() => {
    if (section !== 'marks') {
      tool = null;
      selected = null;
    }
  });

  // The pen: draws strokes on the sheet (in the ink and width chosen), the eraser takes a stroke away.
  let pen = $state<{ ink: NoteInk; width: StrokeWidth; erase: boolean }>({ ink: 'auto', width: 'medium', erase: false });
  // Undo for the pen (⌘Z, the button): the strokes before each change — a stroke, an erase, «clear».
  let history = $state<NoteStroke[][]>([]);
  function setStrokes(next: NoteStroke[]) {
    if (!note) return;
    history = [...history.slice(-49), $state.snapshot(note.strokes) as NoteStroke[]];
    note.strokes = next;
  }
  function undoStroke() {
    if (!note || !history.length) return;
    note.strokes = history.at(-1)!;
    history = history.slice(0, -1);
  }
  const penEdit = $derived(
    section === 'pen'
      ? {
          ink: pen.ink,
          width: pen.width,
          erase: pen.erase,
          onstroke: (points: number[]) => {
            if (note && note.strokes.length < MAX_STROKES) setStrokes([...note.strokes, { ink: pen.ink, width: STROKE_WIDTHS[pen.width], points }]);
          },
          onerase: (i: number) => {
            if (note) setStrokes(note.strokes.filter((_, j) => j !== i));
          },
        }
      : null,
  );

  function removeMark() {
    if (!note || !selected) return;
    note.marks = note.marks.filter((m) => m.id !== selected);
    selected = null;
  }

  function toTop() {
    if (!note || !mark) return;
    const m = mark;
    note.marks = [...note.marks.filter((x) => x.id !== m.id), m];
  }

  // Колёсико над листом: размер выбранного следа, с Shift — поворот.
  function onwheel(e: WheelEvent) {
    if (!mark) return;
    const d = Math.sign(e.deltaY || e.deltaX);
    if (e.shiftKey) mark.angle = (mark.angle + d * 5 + 360) % 360;
    else mark.size = Math.min(MARK_SIZE.max, Math.max(MARK_SIZE.min, +(mark.size * (d > 0 ? 0.92 : 1.08)).toFixed(3)));
  }

  function onkeydown(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable]')) return;
    if (matches(e, 'noteUndo') && history.length) {
      e.preventDefault();
      undoStroke();
      return;
    }
    if (e.key === 'Escape' && (tool || selected)) {
      e.stopPropagation();
      if (tool) tool = null;
      else selected = null;
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
      e.preventDefault();
      removeMark();
    }
  }

  const emblems = Object.entries(SEAL_EMBLEMS) as [SealEmblem, (typeof SEAL_EMBLEMS)[SealEmblem]][];
</script>

<svelte:window {onkeydown} />

<div class="editor">
  <header class="bar">
    <button class="icon-btn" title={t('tools.note.back')} onclick={() => (ui.note = null)}><ChevronLeft size={16} /></button>
    <input class="title" type="text" bind:value={title} title={t('tools.note.titleHint')} onchange={rename} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    <span class="faint status">{missing ? '' : saved ? t('tools.note.saved') : t('tools.note.saving')}</span>
    {#if status}<span class="copied">{status}</span>{/if}
    <div class="spacer"></div>
    <CopyToMenu title={t('tools.note.copyTo')} onpick={copyTo} />
    {#if tgReady() && note && !note.interaction}
      <button class="icon-btn" title={t('tg.noteHint')} onclick={() => sendToTelegram({ kind: 'note', path, title })}><Send size={15} /></button>
    {/if}
    <button class="btn" class:primary={!shown} disabled={!note} onclick={toggleShown}>
      {#if shown}<EyeOff size={14} /> {t('tools.note.removeFromPlayers')}{:else}<Eye size={14} /> {t('tools.note.showToPlayers')}{/if}
    </button>
  </header>

  {#if missing}
    <p class="faint empty">{t('tools.note.cantRead')}</p>
  {:else if note}
    <div class="columns">
      <form class="form" onsubmit={(e) => e.preventDefault()}>
        <!-- The editor in three parts: the text and the sheet, the pen, the marks; the pen draws while its part is open,
             marks are placed while theirs is. -->
        <div class="sections seg" role="tablist">
          {#each SECTIONS as id (id)}
            <button type="button" role="tab" aria-selected={section === id} class:active={section === id} onclick={() => (section = id)}>{t(`tools.note.section.${id}` as never)}</button>
          {/each}
        </div>
        {#if section === 'text'}
        <label class="field">
          <span>{t('handouts.mode')} <HelpTip text={t('handouts.hint')} size={13} /></span>
          <select value={note.interaction?.kind ?? ''} onchange={(e) => {
            const kind = e.currentTarget.value as RevealKind;
            back = false;
            note!.interaction = kind ? { kind, hidden: note!.interaction?.hidden ?? '', code: note!.interaction?.code ?? '' } : undefined;
          }}>
            <option value="">{t('handouts.noneMode')}</option>
            {#each REVEALS as kind}<option value={kind}>{t(`handouts.${kind}`)}</option>{/each}
          </select>
        </label>
        {#if note.interaction && note.interaction.kind !== 'seal'}
          {#if note.interaction.kind === 'code'}
            <label class="field"><span>{t('handouts.pass')}</span><input maxlength="48" bind:value={note.interaction.code} /></label>
            {#if !note.interaction.code.trim()}<small class="warn">{t('handouts.needCode')}</small>{/if}
          {/if}
          <label class="field"><span>{t('handouts.hidden')}</span>
            <textarea rows="4" maxlength="8000" bind:value={note.interaction.hidden}></textarea>
          </label>
          <button type="button" class="btn" onclick={() => back = !back}>{t(back ? 'handouts.original' : 'handouts.preview')}</button>
        {/if}
        <label class="field" for="note-text">
          <span>{t('tools.note.text')} <HelpTip text={t('tools.note.textHint')} size={13} /></span>
          <textarea id="note-text" rows="12" bind:value={note.text} placeholder={t('tools.note.textPlaceholder')}></textarea>
        </label>

        <div class="row">
          <label class="field grow">
            <span>{t('tools.note.font')}</span>
            <select bind:value={note.font}>
              {#each Object.entries(fontGroups) as [g, list] (g)}
                <optgroup label={g}>{#each list as [id, title] (id)}<option value={id}>{title}</option>{/each}</optgroup>
              {/each}
            </select>
          </label>
          <div class="field">
            <span>{t('tools.note.align')}</span>
            <div class="seg">
              <button type="button" class:active={note.align === 'left'} title={t('tools.note.left')} onclick={() => (note!.align = 'left')}><AlignLeft size={14} /></button>
              <button type="button" class:active={note.align === 'center'} title={t('tools.note.center')} onclick={() => (note!.align = 'center')}><AlignCenter size={14} /></button>
              <button type="button" class:active={note.align === 'justify'} title={t('tools.note.justify')} onclick={() => (note!.align = 'justify')}><AlignJustify size={14} /></button>
            </div>
          </div>
        </div>

        <div class="field">
          <span>{t('tools.note.size')}</span>
          <div class="size"><Slider value={note.size} min={2} max={10} step={0.1} oninput={(v) => (note!.size = v)} /><span class="faint">{note.size.toFixed(1)}</span></div>
        </div>

        <div class="field">
          <span title={t('tools.note.shakyHint')}>{t('tools.note.shaky')}</span>
          <div class="size"><Slider value={note.shaky} min={0} max={1} step={0.01} oninput={(v) => (note!.shaky = v)} /><span class="faint">{Math.round(note.shaky * 100)}</span></div>
        </div>

        <div class="row">
          <label class="field grow">
            <span>{t('tools.note.paper')}</span>
            <select value={note.paper} onchange={(e) => (note!.paper = e.currentTarget.value as Paper)}>
              {#each Object.entries(NOTE_PAPERS) as [id, title] (id)}<option value={id}>{title}</option>{/each}
            </select>
          </label>
          <label class="field grow">
            <span>{t('tools.note.edge')}</span>
            <select value={note.edge} onchange={(e) => (note!.edge = e.currentTarget.value as NoteEdge)}>
              {#each Object.entries(NOTE_EDGES) as [id, title] (id)}<option value={id}>{title}</option>{/each}
            </select>
          </label>
          <label class="field grow">
            <span>{t('tools.note.shape')}</span>
            <select value={note.shape} onchange={(e) => (note!.shape = e.currentTarget.value as NoteShape)}>
              {#each Object.entries(NOTE_SHAPES) as [id, s] (id)}<option value={id}>{s.title}</option>{/each}
            </select>
          </label>
        </div>

        <div class="row">
          <label class="field grow">
            <span>{t('tools.note.ink')}</span>
            <select value={note.ink} onchange={(e) => (note!.ink = e.currentTarget.value as NoteInk)}>
              {#each Object.entries(NOTE_INKS) as [id, i] (id)}<option value={id}>{i.title}</option>{/each}
            </select>
          </label>
          <label class="field grow">
            <span>{t('tools.note.state')}</span>
            <select value={note.crease} onchange={(e) => (note!.crease = e.currentTarget.value as NoteCrease)}>
              {#each Object.entries(NOTE_CREASES) as [id, title] (id)}<option value={id}>{title}</option>{/each}
            </select>
          </label>
          <div class="field">
            <span>{t('tools.note.stains')}</span>
            <button type="button" class="btn" title={t('tools.note.reshuffleHint')} onclick={() => (note!.seed = Math.floor(Math.random() * 10000))}><Dices size={14} /> {t('tools.note.reshuffle')}</button>
          </div>
        </div>

        <div class="row">
          <label class="field grow">
            <span>{t('tools.note.signature')}</span>
            <input type="text" bind:value={note.signature} placeholder={t('tools.note.signaturePlaceholder')} />
          </label>
          <label class="field">
            <span>{t('tools.note.signatureFont')}</span>
            <select bind:value={note.signatureFont}>
              {#each Object.entries(fontGroups) as [g, list] (g)}
                <optgroup label={g}>{#each list as [id, title] (id)}<option value={id}>{title}</option>{/each}</optgroup>
              {/each}
            </select>
          </label>
        </div>


        {:else if section === 'pen'}
        <section class="marks">
          <div class="marks-head">
            <span>{t('tools.note.pen')}</span>
            {#if history.length}
              <button type="button" class="link" title={hint(t('tools.note.penUndo'), 'noteUndo')} onclick={undoStroke}><Undo2 size={12} /> {t('tools.note.penUndo')}</button>
            {/if}
            {#if note.strokes.length}
              <button type="button" class="link" onclick={() => confirm(t('tools.note.penClearQ')) && setStrokes([])}><Eraser size={12} /> {t('tools.note.penClear')}</button>
            {/if}
          </div>
          <div class="pen-row">
            <div class="seg">
              <button type="button" class:active={!pen.erase} onclick={() => (pen.erase = false)}><PenLine size={14} /> {t('tools.note.penDraw')}</button>
              <button type="button" class:active={pen.erase} onclick={() => (pen.erase = true)}><Eraser size={14} /> {t('tools.note.penErase')}</button>
            </div>
            <div class="inks" role="radiogroup" aria-label={t('tools.note.ink')}>
              {#each Object.entries(NOTE_INKS) as [id, i] (id)}
                <button type="button" role="radio" aria-checked={pen.ink === id} class="ink-chip" class:active={pen.ink === id} class:auto={!i.color} style:--c={i.color || 'transparent'} title={i.title} onclick={() => ((pen.ink = id as NoteInk), (pen.erase = false))}></button>
              {/each}
            </div>
            <div class="seg">
              {#each Object.keys(STROKE_WIDTHS) as w (w)}
                <button type="button" class:active={pen.width === w} title={t(`tools.note.penWidth.${w}` as never)} onclick={() => ((pen.width = w as StrokeWidth), (pen.erase = false))}>
                  <span class="dot-w" style:--w="{w === 'thin' ? 2 : w === 'medium' ? 4 : 7}px"></span>
                </button>
              {/each}
            </div>
          </div>
          <small class="faint">{t(pen.erase ? 'tools.note.penErasing' : 'tools.note.penDrawing', { keys: hotkeyLabel('noteUndo') })}</small>
        </section>

        {:else}
        <section class="marks">
          <div class="marks-head">
            <span>{t('tools.note.marks')}</span>
            {#if note.marks.length}
              <button type="button" class="link" title={t('tools.note.clearMarksHint')} onclick={() => ((note!.marks = []), (selected = null))}><Eraser size={12} /> {t('tools.note.clearMarks')}</button>
            {/if}
          </div>
          {#each Object.entries(markGroups) as [g, kinds] (g)}
            <div class="palette" aria-label={g}>
              {#each kinds as k (k)}
                <button type="button" class:active={tool === k} title={tool === k ? hint(t('tools.note.stopPlacing'), 'noteStop') : t('tools.note.placeHint', { mark: NOTE_MARKS[k].title })} onclick={() => ((tool = tool === k ? null : k), (selected = null))}>
                  <svg viewBox="-110 -110 220 220" aria-hidden="true">{@html icon(k)}</svg>
                  <span>{NOTE_MARKS[k].title}</span>
                </button>
              {/each}
            </div>
          {/each}
          <small class="faint">
            {#if tool}{t('tools.note.placing', { mark: NOTE_MARKS[tool].title.toLowerCase() })}
            {:else}<Lead text={t('tools.note.markHelp')} />{/if}
          </small>

          {#if mark}
            {@const tints: readonly NoteTint[] = NOTE_MARKS[mark.kind].tints}
            <div class="selected">
              <div class="sel-head">
                <strong>{NOTE_MARKS[mark.kind].title}</strong>
                <div class="spacer"></div>
                <button type="button" class="icon-btn" title={t('tools.note.otherPattern')} onclick={() => (mark!.seed = Math.floor(Math.random() * 1e6))}><Dices size={14} /></button>
                <button type="button" class="icon-btn" title={t('tools.note.toTop')} onclick={toTop}><ArrowUpToLine size={14} /></button>
                <button type="button" class="icon-btn" title={t('tools.note.removeMark')} onclick={removeMark}><Trash2 size={14} /></button>
              </div>
              {#if tints.length > 1}
                <label class="field">
                  <span>{t('tools.note.color')}</span>
                  <select value={markTint(mark)} onchange={(e) => (mark!.tint = e.currentTarget.value as NoteTint)}>
                    {#each tints as tint (tint)}<option value={tint}>{NOTE_TINTS[tint].title}</option>{/each}
                  </select>
                </label>
              {/if}
              {#if mark.kind === 'seal' || mark.kind === 'stamp'}
                {@const kind = mark.kind}
                <label class="field">
                  <span>{kind === 'seal' ? t('tools.note.sealLetter') : t('tools.note.stampText')}</span>
                  <input
                    type="text"
                    maxlength={SEAL_TEXT_MAX[kind]}
                    value={mark.text ?? ''}
                    placeholder={kind === 'seal' ? t('tools.note.sealLetterPh') : t('notes.defaultStamp')}
                    oninput={(e) => (mark!.text = e.currentTarget.value)}
                  />
                </label>
                <div class="field">
                  <span>{t('tools.note.emblem')}</span>
                  <div class="emblems">
                    <button type="button" class:active={!mark.emblem} title={t('tools.note.noEmblem')} onclick={() => (mark!.emblem = undefined)}>—</button>
                    {#each emblems as [id, e] (id)}
                      <button type="button" class:active={mark.emblem === id} title={e.title} onclick={() => (mark!.emblem = id)}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{#each e.paths as d (d)}<path {d} />{/each}</svg>
                      </button>
                    {/each}
                  </div>
                </div>
                {#if kind === 'seal'}
                  <label class="check"><input type="checkbox" checked={!!mark.broken} onchange={(e) => (mark!.broken = e.currentTarget.checked || undefined)} /> {t('tools.note.broken')}</label>
                {/if}
              {/if}
              <div class="field">
                <span>{t('tools.note.markSize')}</span>
                <div class="size"><Slider value={mark.size} min={MARK_SIZE.min} max={MARK_SIZE.max} step={0.005} oninput={(v) => (mark!.size = v)} /><span class="faint">{Math.round(mark.size * 100)}</span></div>
              </div>
              <div class="field">
                <span>{t('tools.note.rotation')}</span>
                <div class="size"><Slider value={mark.angle} min={0} max={360} step={1} oninput={(v) => (mark!.angle = v)} /><span class="faint">{Math.round(mark.angle)}°</span></div>
              </div>
              <div class="field">
                <span>{t('tools.note.strength')}</span>
                <div class="size"><Slider value={mark.opacity} min={0.1} max={1} step={0.01} oninput={(v) => (mark!.opacity = v)} /><span class="faint">{Math.round(mark.opacity * 100)}</span></div>
              </div>
            </div>
          {/if}
        </section>
        {/if}
      </form>

      <div class="preview">
        <div class="paper" {onwheel}><NotePaper note={section === 'text' && turned ? turned : note} shadow bind:overflow edit={{ selected, placing: !!tool, onpick, pen: penEdit }} /></div>
        {#if overflow}
          <p class="warn"><TriangleAlert size={14} /> {t('tools.note.overflow')}</p>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .sections {
    align-self: flex-start;
    margin-bottom: 4px;
  }
  .seg.sections button {
    width: auto;
    padding: 0 12px;
    white-space: nowrap;
  }
  .pen-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 4px 0;
  }
  .pen-row .seg button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    width: auto;
    padding: 0 8px;
    white-space: nowrap;
  }
  .inks {
    display: flex;
    gap: 4px;
  }
  .ink-chip {
    width: 20px;
    height: 20px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--c);
    cursor: pointer;
  }
  .ink-chip.auto {
    background: linear-gradient(135deg, #3b2412 50%, #ead9b2 50%);
  }
  .ink-chip.active {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .dot-w {
    display: inline-block;
    width: 14px;
    height: var(--w);
    border-radius: 999px;
    background: currentColor;
  }
  .editor {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border);
  }
  .title {
    min-width: 220px;
    padding: 3px 6px;
    border-color: transparent;
    background: none;
    font-size: 17px;
    font-weight: 600;
  }
  .title:hover,
  .title:focus {
    border-color: var(--border);
  }
  .status {
    font-size: 12px;
  }
  .spacer {
    flex: 1;
  }
  .copied {
    color: var(--accent);
    font-size: 12px;
  }
  .columns {
    display: grid;
    grid-template-columns: minmax(320px, 440px) 1fr;
    flex: 1;
    min-height: 0;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    overflow: auto;
    border-right: 1px solid var(--border);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .field > span {
    color: var(--text-muted);
    font-size: 12px;
  }
  .row {
    display: flex;
    gap: 10px;
    align-items: flex-end;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  textarea {
    width: 100%;
    resize: vertical;
    font: inherit;
    line-height: 1.45;
  }
  small {
    font-size: 11px;
  }
  .size {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .size > :global(*:first-child) {
    flex: 1;
  }
  .size span {
    width: 28px;
    font-size: 12px;
    text-align: right;
  }
  .seg {
    display: flex;
    padding: 2px;
    border: 1px solid var(--border);
    border-radius: var(--radius-s);
  }
  .seg button {
    display: grid;
    place-items: center;
    width: 30px;
    height: 24px;
    border: 0;
    border-radius: 3px;
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .seg button.active {
    background: var(--accent);
    color: var(--on-accent);
  }
  .preview {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    padding: 24px;
    background: #17130f;
  }
  .paper {
    flex: 1;
    min-height: 0;
  }
  .warn {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: #f0c45a;
    font-size: 12px;
  }
  .marks {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 10px;
    border-top: 1px solid var(--border);
  }
  .marks-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    color: var(--text-muted);
    font-size: 12px;
  }
  .link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text-muted);
    font-size: 12px;
    cursor: pointer;
  }
  .link:hover {
    color: var(--text-normal);
  }
  .palette {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
  }
  .palette button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 4px 2px;
    border: 1px solid var(--border);
    border-radius: var(--radius-s);
    background: #e3c58f;
    color: #3b2412;
    font-size: 10.5px;
    line-height: 1.15;
    cursor: pointer;
  }
  .palette button:hover {
    border-color: var(--text-muted);
  }
  .palette button.active {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .palette svg {
    width: 34px;
    height: 34px;
  }
  .selected {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
    padding: 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-m);
  }
  .emblems {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
  }
  .emblems button {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-s);
    background: none;
    color: var(--text-muted);
    cursor: pointer;
  }
  .emblems button.active {
    border-color: var(--accent);
    color: var(--text-normal);
  }
  .emblems svg {
    width: 16px;
    height: 16px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    cursor: pointer;
  }
  .sel-head {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .empty {
    padding: 40px;
    text-align: center;
  }
</style>
