// Раздатка на экране игроков: картинка или записка поверх карты и портретов, пока мастер её не уберёт.
import { randomUUID } from 'node:crypto';
import { defineModule, type ModuleContext } from '../../shared/module';
import { allFiles } from '../../shared/vault';
import { isNotePath } from '../../shared/notes';
import { BUILTIN, type Entry } from '../../shared/compendium';
import { LIBRARY } from '../../shared/vault';
import { readNoteFile } from '../../main/notes';
import { isSketchPath } from '../../shared/sketch';
import { readSketchFile } from '../../main/sketches';
import { ROLL_RESULT } from '../../shared/rolltable';
import { getCard } from '../../main/cards';
import { playerCard } from '../../shared/players';
import { handoutRef, type HandoutsState } from './types';

// A sheet on the screen: what a player's phone would get, with the id (the players' window reads the table's
// values by it). Not found (the cards are not read yet, or it was deleted) — nothing is drawn.
function withCard(s: HandoutsState): HandoutsState {
  const ref = s.current ? handoutRef(s.current) : null;
  if (!ref) return s.card ? { ...s, card: null } : s;
  const c = getCard(ref);
  return { ...s, card: c ? { ...playerCard(c), id: c.id } : null };
}

// Записка у игроков — её содержимое с диска (перечитывается при каждом изменении файлов хранилища).
function withNote(s: HandoutsState, ctx: ModuleContext): HandoutsState {
  // Запись справочника у игроков — только пока показана именно она.
  if (s.entry && !s.current) s = { ...s, entry: null };
  s = withCard(s);
  const abs = s.current && isNotePath(s.current) ? ctx.vault.resolve(s.current) : null;
  const note = abs ? readNoteFile(abs) : null;
  // A canvas: the same (it changes while the GM draws — the file is reread after every line).
  const sAbs = s.current && isSketchPath(s.current) ? ctx.vault.resolve(s.current) : null;
  const sketch = sAbs ? readSketchFile(sAbs) : null;
  if (note === null && s.note === null && sketch === null && !s.sketch) return s;
  const reveal = note?.interaction
    ? s.reveal && JSON.stringify(s.note) === JSON.stringify(note) ? s.reveal : { id: randomUUID(), open: false }
    : undefined;
  return { ...s, note, sketch, reveal };
}

// Если файл удалили из хранилища, убираем его с экрана.
function prune(s: HandoutsState, ctx: ModuleContext): HandoutsState {
  const tree = ctx.vault.tree;
  if (!tree || !s.current) return withNote(s, ctx);
  // Запись справочника из библиотеки — вне хранилища, её не проверяем.
  // So is a roll table's result (an entry made by the roll log).
  if (handoutRef(s.current)) return withNote(s, ctx);
  if ((s.current.startsWith(LIBRARY) || s.current.startsWith(BUILTIN) || s.current.startsWith(ROLL_RESULT)) && s.entry) return s;
  const exists = allFiles(tree).some((f) => f.path === s.current && (f.kind === 'image' || f.kind === 'note' || f.kind === 'sketch' || f.kind === 'entry'));
  return withNote(exists ? s : { ...s, current: null }, ctx);
}

const initialState: HandoutsState = { current: null, note: null };

export default defineModule({
  id: 'handouts',
  persist: true,
  initialState,

  init: (s, ctx) => prune({ ...s, reveal: undefined }, ctx),
  onTreeChange: prune,

  actions: {
    reveal(s, { id, answer }: { id: string; answer?: string }) {
      const mode = s.note?.interaction;
      if (!mode || !s.reveal || s.reveal.id !== id || s.reveal.open) return s;
      if (mode.kind === 'code' && (!mode.code.trim() || mode.code.trim() !== answer?.trim())) return s;
      return { ...s, reveal: { id, open: true } };
    },
    // The GM can bypass a riddle or close the letter for another attempt.
    flipReveal(s) {
      if (!s.note?.interaction || !s.reveal) return s;
      return { ...s, reveal: { id: randomUUID(), open: !s.reveal.open } };
    },
    // Показать раздатку; та же самая — убрать.
    toggle(s, { path }: { path: string }, ctx) {
      return withNote({ ...s, current: s.current === path ? null : path, entry: null }, ctx);
    },

    // Запись справочника: показать (та же — убрать). Окно передаёт запись целиком.
    toggleEntry(s, { path, entry }: { path: string; entry: Entry }) {
      return s.current === path ? { ...s, current: null, entry: null, note: null, sketch: null, card: null } : { ...s, current: path, entry, note: null, sketch: null, card: null };
    },

    // A card's sheet: show (the same — take away).
    toggleCard(s, { path }: { path: string }, ctx) {
      return withNote({ ...s, current: s.current === path ? null : path, entry: null }, ctx);
    },

    // Cards changed: the sheet on the screen follows.
    refreshCard(s) {
      return withCard(s);
    },

    // Файл раздатки переименовали: показ остаётся (с той же запиской или записью).
    move(s, { from, to }: { from: string; to: string }) {
      return s.current === from ? { ...s, current: to } : s;
    },

    // Запись поправили, пока она у игроков, — обновить у них.
    updateEntry(s, { path, entry }: { path: string; entry: Entry }) {
      return s.current === path ? { ...s, entry } : s;
    },

    // Показать именно эту раздатку (null — убрать): так включаются сцены.
    set(s, { path }: { path: string | null }, ctx) {
      return withNote({ ...s, current: path, reveal: undefined, entry: path && path === s.current ? s.entry : null }, ctx);
    },

    clear(s) {
      return initialState;
    },
  },
});
