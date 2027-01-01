// Карточки: встроенный SRD (только чтение), библиотека пользователя и карточки хранилища.
// В общее состояние приложения они не входят: его рассылают во все окна после каждого действия,
// а карточек — сотни. Окна получают краткий список и запрашивают полную карточку по ссылке.
//
// На диске:
// - библиотека: <библиотека>/cards/*.json, картинки — <библиотека>/images/;
// - хранилище: файлы *.json в папках бестиария (monsters / монстры / bestiary / …) на любой глубине —
//   у каждого приключения свои. Картинки — любые картинки хранилища, а добавленные с диска копируются
//   в папку карточки.
// - правки встроенных карточек: файлы библиотеки с полем overrides (id карточки SRD) — см. «Правки встроенных».
// Пути картинок — от корня библиотеки или хранилища, через «/».
// id карточки хранится в её файле; если его нет или он повторяется (файл скопировали руками), берётся
// производный от пути — и записывается в файл при следующем сохранении.
import { upgradeCard } from '../shared/oldcards';
import { t } from '../shared/i18n';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { app, BrowserWindow } from 'electron';
import type { Card, CardRef, CardScope, CardSummary, ImportMatch, ImportPreview } from '../shared/cards';
import { cardAsset, defaultSide, importId, refKey } from '../shared/cards';
import { folderRole, roleFolders, roleNames, type VaultFolder } from '../shared/vault';
import { inventoryPlugin, hasInventory, importersOf, sheetInventory, systemOf, systems } from '../systems';
import { changeItems, inventoryAction } from '../shared/inventory';
import type { PlayerUsage } from '../shared/players';
import { PLUGINS } from '../systems/plugins';
import type { AccountCharacter, CardImporter, ImportedCard } from '../systems/importer';
import { clipboardText, freeName, writeJsonAtomic } from './files';
import { accountFetch, accountToken } from './accounts';
import { discard } from './trash';
import { contentDirs, setContentLibrary } from './content';

const cards = new Map<string, Card>();
// Файл каждой своей карточки (ключ — refKey).
const files = new Map<string, string>();
let summaries: CardSummary[] | null = null;

let libraryRoot: string | null = null;
let vaultRoot: string | null = null;
let vaultTree: VaultFolder | null = null;

// Корень места хранения: от него считаются пути картинок.
// Портреты встроенных карточек хранятся в библиотеке (см. «Портреты встроенных карточек»), поэтому у SRD
// тот же корень, что у библиотеки.
export const scopeRoot = (scope: CardScope) => (scope === 'vault' ? vaultRoot : libraryRoot);

// Путь внутри корня (через «/») -> абсолютный. null — выходит за пределы корня.
function inside(root: string | null, rel: string): string | null {
  if (!root) return null;
  const abs = path.resolve(root, ...rel.split('/'));
  return abs === root || abs.startsWith(root + path.sep) ? abs : null;
}

const toRel = (root: string, abs: string) => path.relative(root, abs).split(path.sep).join('/');

// Built-in bestiary: the packages installed (<library>/content/<id>/bestiary/, main/content.ts).
function loadBuiltin() {
  builtin.clear();
  for (const key of [...cards.keys()]) if (key.startsWith('srd:')) cards.delete(key);
  for (const dir of contentDirs('bestiary')) {
    let list: string[] = [];
    try {
      list = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    } catch {
      continue;
    }
    for (const f of list) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as Card[];
        for (const c of data) builtin.set(c.id, c);
      } catch (e) {
        console.error('Could not read the built-in bestiary', f, e);
      }
    }
  }
}

// Content of systems installed or removed: the built-in cards are read again.
export function reloadBuiltin() {
  loadBuiltin();
  applySrd();
  changed();
}

// ---------- Портреты встроенных карточек ----------
// Встроенные карточки только для чтения, но портрет к ним добавить можно: портреты хранятся в библиотеке
// (<библиотека>/srd.json, картинки — в images/) и подмешиваются при чтении. Ключ — оригинал карточки, так что
// портрет общий для всех её переводов.
const builtin = new Map<string, Card>();
let srdPortraits: Record<string, string[]> = {};

// ---------- Правки встроенных карточек ----------
// Встроенные файлы не меняются. «Править» у карточки SRD сохраняет правку — карточку в библиотеке с полем
// overrides: <id карточки SRD>. Она заменяет встроенную под той же ссылкой (srd:<id>): бои, метки, жетоны и
// переводы продолжают на неё указывать. Среди карточек библиотеки правка не показывается; удалить её (в корзину) —
// «Вернуть как в SRD». Портреты и у исправленной карточки — из srd.json (общие для всех её языков).
const overrides = new Map<string, { file: string; card: Card }>();

const srdFile = () => libraryRoot && path.join(libraryRoot, 'srd.json');
const srdKey = (c: Card) => (c.origin?.relation === 'translation' ? c.origin.id : c.id);

function applySrd() {
  for (const [id, orig] of builtin) {
    const o = overrides.get(id)?.card;
    // У правки своё содержимое, но место в группе переводов и источник — встроенной карточки.
    const c: Card = o ? { ...o, id, origin: orig.origin, source: orig.source, portraits: orig.portraits } : orig;
    delete c.overrides;
    const portraits = srdPortraits[srdKey(orig)];
    cards.set(refKey({ scope: 'srd', id }), portraits?.length ? { ...c, portraits } : c);
  }
}

function loadSrdPortraits() {
  srdPortraits = {};
  const file = srdFile();
  try {
    if (file && fs.existsSync(file)) srdPortraits = (JSON.parse(fs.readFileSync(file, 'utf8')) as { portraits?: Record<string, string[]> }).portraits ?? {};
  } catch (e) {
    console.error('Could not read built-in card portraits', file, e);
  }
  applySrd();
}

export function setSrdPortraits(ref: CardRef, portraits: string[]) {
  const c = builtin.get(ref.id);
  const file = srdFile();
  if (ref.scope !== 'srd' || !c || !file) return;
  const key = srdKey(c);
  if (portraits.length) srdPortraits[key] = portraits;
  else delete srdPortraits[key];
  writeJsonAtomic(file, { portraits: srdPortraits });
  applySrd();
  changed();
}

// Все *.json в папке и вложенных (скрытые пропускаются).
function jsonFiles(dir: string, depth = 0): string[] {
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const abs = path.join(dir, e.name);
    if (e.isDirectory() && depth < 6) out.push(...jsonFiles(abs, depth + 1));
    else if (e.isFile() && e.name.toLowerCase().endsWith('.json')) out.push(abs);
  }
  return out;
}

const validId = (id: unknown): id is string => typeof id === 'string' && /^[\w.-]{1,80}$/.test(id);
const pathId = (root: string, abs: string) =>
  `${slug(path.basename(abs, '.json')) || 'card'}-${createHash('sha1').update(toRel(root, abs)).digest('hex').slice(0, 6)}`;

// Читает карточки из файлов. Не карточки (другие JSON) и битые файлы пропускаются, но не трогаются.
function loadFiles(scope: CardScope, root: string, list: string[]) {
  for (const key of [...cards.keys()]) {
    if (key.startsWith(scope + ':')) {
      cards.delete(key);
      files.delete(key);
    }
  }
  for (const abs of list) {
    try {
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8')) as Card;
      if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || raw.stats === undefined) continue;
      const c = upgradeCard(raw);
      let id = validId(c.id) ? c.id : pathId(root, abs);
      if (cards.has(refKey({ scope, id }))) id = pathId(root, abs);
      const key = refKey({ scope, id });
      cards.set(key, { ...c, id, portraits: c.portraits ?? [], tags: c.tags ?? [], notes: c.notes ?? '' });
      files.set(key, abs);
    } catch (e) {
      console.error('Could not read a card', abs, e);
    }
  }
}

function loadLibrary() {
  if (!libraryRoot) return;
  loadFiles('library', libraryRoot, jsonFiles(path.join(libraryRoot, 'cards')));
  // Правки встроенных — не карточки библиотеки, а замена встроенных.
  overrides.clear();
  for (const [key, c] of [...cards]) {
    if (!key.startsWith('library:') || !c.overrides || !builtin.has(c.overrides)) continue;
    overrides.set(c.overrides, { file: files.get(key)!, card: c });
    cards.delete(key);
    files.delete(key);
  }
  applySrd();
}

export const isEditedSrd = (ref: CardRef) => ref.scope === 'srd' && overrides.has(ref.id);

// Сохранить правку встроенной карточки (в свой файл библиотеки или новый). Портреты — в srd.json.
function saveSrdEdit(card: Card): CardRef {
  const orig = builtin.get(card.id);
  if (!orig || !libraryRoot) throw new Error(t('core.builtinNotFound'));
  const ref: CardRef = { scope: 'srd', id: card.id };
  const prev = overrides.get(card.id);
  let file = prev?.file;
  if (!file) {
    const dir = path.join(libraryRoot, 'cards');
    fs.mkdirSync(dir, { recursive: true });
    file = path.join(dir, fileName(dir, card.name));
  }
  const { portraits, origin: _origin, source: _source, ...rest } = card;
  writeJsonAtomic(file, { ...rest, id: prev?.card.id ?? newId('library', card.name), overrides: card.id, portraits: [], format: 1 });
  const key = srdKey(orig);
  if (portraits.length) srdPortraits[key] = portraits;
  else delete srdPortraits[key];
  const pf = srdFile();
  if (pf) writeJsonAtomic(pf, { portraits: srdPortraits });
  loadLibrary();
  changed();
  return ref;
}

// «Вернуть как в SRD»: файл правки — в корзину (оттуда правку можно вернуть). false — правки нет.
export function revertSrd(ref: CardRef): boolean {
  const o = ref.scope === 'srd' ? overrides.get(ref.id) : undefined;
  if (!o || !libraryRoot) return false;
  discard(libraryRoot, [toRel(libraryRoot, o.file)], { title: t('core.srdEditTrash', { name: o.card.name }), kind: 'card' });
  loadLibrary();
  changed();
  return true;
}

// Папки, куда приложение только что записало карточки: в дереве хранилища они появятся только после
// пересканирования (новая папка «monsters»), а карточки должны быть видны сразу.
const written = new Set<string>();

// Папки хранилища, где живут карточки (пути внутри хранилища): бестиарий — монстры, characters — NPC рядом
// со своими портретами, party — персонажи игроков.
const roleFolderPaths = (role: 'bestiary' | 'characters' | 'party') =>
  vaultTree ? roleFolders(vaultTree, role, '').map((r) => r.folder.path) : [];

function cardFolders(): string[] {
  const known = [...roleFolderPaths('bestiary'), ...roleFolderPaths('characters'), ...roleFolderPaths('party')];
  const extra = [...written].filter((p) => !known.some((k) => p === k || p.startsWith(k + '/')));
  return [...known, ...extra];
}

const bestiaryFolders = () => roleFolderPaths('bestiary');

function loadVault() {
  const list = vaultRoot ? cardFolders().flatMap((p) => jsonFiles(inside(vaultRoot, p)!)) : [];
  loadFiles('vault', vaultRoot ?? '', list);
}

// Systems came or went (packs installed, deleted): the cards' lines are made by them — made again.
export const systemsChanged = () => changed();

// The core's own watcher of the cards (the players' sheets).
let onChanged = () => {};
export const onCardsChanged = (f: () => void) => (onChanged = f);

function changed() {
  summaries = null;
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send('cards:changed');
  onChanged();
}

export function initCards(library: string) {
  setLibrary(library);
}

// Карточки библиотеки, изменённые снаружи (в редакторе, синхронизацией): перечитываем с задержкой,
// чтобы пачка изменений обработалась один раз.
let libraryWatcher: fs.FSWatcher | null = null;
function watchLibrary(root: string) {
  libraryWatcher?.close();
  libraryWatcher = null;
  const dir = path.join(root, 'cards');
  let timer: NodeJS.Timeout | null = null;
  try {
    fs.mkdirSync(dir, { recursive: true });
    libraryWatcher = fs.watch(dir, { recursive: true }, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (libraryRoot !== root) return;
        loadLibrary();
        changed();
      }, 300);
    });
    libraryWatcher.on('error', () => {
      /* папку могли удалить; карточки перечитаются при следующем сохранении */
    });
  } catch {
    libraryWatcher = null;
  }
}

export function setLibrary(root: string) {
  libraryRoot = root;
  // The built-in cards of the content installed in this library.
  setContentLibrary(root);
  loadBuiltin();
  watchLibrary(root);
  loadLibrary();
  loadSrdPortraits();
  changed();
}

export const libraryPath = () => libraryRoot;

// Открыто другое хранилище (null — закрыто) или в нём изменились файлы.
export function setCardsVault(root: string | null, tree: VaultFolder | null) {
  if (root !== vaultRoot) written.clear();
  vaultRoot = root;
  vaultTree = tree;
  loadVault();
  changed();
}

function summarize(ref: CardRef, c: Card): CardSummary {
  const sys = systemOf(c.system);
  let subtitle = '';
  let rank: number | null = null;
  let combat: CardSummary['combat'] = { hp: null, ac: null, initiative: 0 };
  try {
    subtitle = sys.subtitle(c.stats, c.lang);
    rank = sys.rank(c.stats);
    combat = sys.combat(c.stats);
  } catch {
    /* карточка заполнена не до конца — покажем без подробностей */
  }
  const file = files.get(refKey(ref));
  // Ignore missing files in the UI only. Keep the original paths in the editable
  // card so a restored portrait is picked up on the next vault scan.
  const portraits = ref.scope === 'vault' ? c.portraits.filter(p => {
    const file = typeof p === 'string' && inside(vaultRoot, p);
    try { return file && fs.statSync(file).isFile(); } catch { return false; }
  }) : c.portraits;
  return {
    ref,
    kind: c.kind,
    ...(c.links ? { links: c.links } : {}),
    ...(c.roomCharacter ? { roomCharacter: c.roomCharacter } : {}),
    ...(c.roomPaused ? { roomPaused: true } : {}),
    ...(c.roomDetached ? { roomDetached: true } : {}),
    system: c.system,
    lang: c.lang,
    name: c.name,
    ...(c.origin ? { origin: c.origin } : {}),
    ...(ref.scope === 'vault' && file && vaultRoot ? { folder: cardFolder(file), file: toRel(vaultRoot, file) } : {}),
    side: c.side ?? defaultSide(c.kind),
    tags: c.tags,
    portrait: portraits[0] ?? null,
    images: portraits.map((p) => cardAsset(ref.scope, p)),
    subtitle,
    rank,
    combat,
    ...(ref.scope === 'srd' && overrides.has(ref.id) ? { edited: true } : {}),
  };
}

// Папка бестиария, в которой лежит файл карточки хранилища (путь внутри хранилища).
function cardFolder(file: string): string {
  const rel = toRel(vaultRoot!, file);
  return cardFolders().find((p) => rel.startsWith(p + '/')) ?? toRel(vaultRoot!, path.dirname(file));
}

export function listCards(): CardSummary[] {
  if (!summaries) {
    summaries = [];
    for (const [key, c] of cards) {
      const i = key.indexOf(':');
      summaries.push(summarize({ scope: key.slice(0, i) as CardScope, id: key.slice(i + 1) }, c));
    }
  }
  return summaries;
}

export const getCard = (ref: CardRef): Card | null => cards.get(refKey(ref)) ?? null;

// ---------- Запись ----------

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function slug(name: string): string {
  return [...name.toLowerCase()]
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

// «Вождь огров» -> «vozhd-ogrov-3f9a»: читаемо и со случайным хвостом, чтобы не столкнуться.
function newId(scope: CardScope, name: string): string {
  for (;;) {
    const id = `${slug(name) || 'card'}-${randomBytes(2).toString('hex')}`;
    if (!cards.has(refKey({ scope, id }))) return id;
  }
}

// Имя файла новой карточки — её название: «Тыквенный ужас.json».
const fileName = (dir: string, name: string) =>
  freeName(dir, `${name.replace(/[/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || t('core.name.card')}.json`);

// Папка для новой карточки: в библиотеке — cards/, в хранилище — выбранная папка бестиария.
function targetDir(scope: CardScope, folder?: string): string | null {
  if (scope === 'library') return libraryRoot && path.join(libraryRoot, 'cards');
  if (scope === 'vault') return folder !== undefined ? inside(vaultRoot, folder) : null;
  return null;
}

// Запомнить папку записанного файла хранилища (см. written).
function remember(scope: CardScope, file: string) {
  if (scope === 'vault' && vaultRoot) written.add(toRel(vaultRoot, path.dirname(file)));
}

function reload(scope: CardScope) {
  if (scope === 'library') loadLibrary();
  else if (scope === 'vault') loadVault();
}

// Картинку хранилища переименовали: поправить портреты своих карточек хранилища, где она есть.
export function renameVaultImage(from: string, to: string) {
  let touched = false;
  for (const [key, file] of files) {
    const card = cards.get(key);
    if (!key.startsWith('vault:') || !card?.portraits.includes(from)) continue;
    writeJsonAtomic(file, { ...card, portraits: card.portraits.map((p) => (p === from ? to : p)), format: 1 });
    touched = true;
  }
  if (touched) {
    reload('vault');
    changed();
  }
}

// Сохраняет карточку. Уже существующая (id есть в этом месте) пишется в свой файл, новая — в папку folder
// (для хранилища; папка создаётся, если её нет). Возвращает ссылку на карточку.
export function saveCard(scope: CardScope, card: Card, folder?: string): CardRef {
  if (scope === 'srd') return saveSrdEdit(card);
  const existing = card.id ? files.get(refKey({ scope, id: card.id })) : undefined;
  const id = existing ? card.id : newId(scope, card.name);
  let file = existing;
  if (!file) {
    const dir = targetDir(scope, folder);
    if (!dir) throw new Error(t('core.noCardFolder'));
    fs.mkdirSync(dir, { recursive: true });
    file = path.join(dir, fileName(dir, card.name));
  }
  const inventory = existing ? getCard({ scope, id })?.inventory : undefined;
  writeJsonAtomic(file, { ...card, ...(inventory ? { inventory } : {}), id, format: 1 });
  remember(scope, file);
  reload(scope);
  changed();
  return { scope, id };
}

// A sheet edits only its own stored stats. Reject stale forms, including simultaneous phone changes.
export function updateSheetStats(ref: CardRef, before: unknown, stats: unknown): boolean {
  if (ref.scope === 'srd') return false;
  const card = getCard(ref);
  const file = files.get(refKey(ref));
  if (!file || card?.kind !== 'character' || JSON.stringify(card.stats) !== JSON.stringify(before)) return false;
  const next = { ...card, stats };
  writeJsonAtomic(file, next);
  cards.set(refKey(ref), next);
  changed();
  return true;
}

// Both clients apply changes to the latest card in the same main process.
export function updateInventory(ref: CardRef, raw: unknown, usage: PlayerUsage): boolean {
  if (ref.scope === 'srd') return false;
  const card = getCard(ref);
  const file = files.get(refKey(ref));
  const action = inventoryAction(raw);
  if (!file || !card || card.kind !== 'character' || !hasInventory(card.system) || !action) return false;
  const plugin = inventoryPlugin(card.system);
  let next: Card;
  if (action.type === 'inventoryCoins') {
    const stats = plugin?.adjustCoins?.(card.stats, action.coin, action.delta);
    if (!stats) return false;
    next = { ...card, stats };
  } else {
    if (action.type === 'inventoryEquip' && !plugin?.equip) return false;
    const inventory = changeItems(sheetInventory(card, usage), action, randomUUID);
    if (!inventory) return false;
    next = { ...card, inventory };
  }
  writeJsonAtomic(file, next);
  cards.set(refKey(ref), next);
  changed();
  return true;
}

// Удаляет файл карточки. images — её картинки, которые удалить вместе с ней (см. ownImages).
// toTrash — в корзину приложения одним элементом (их можно вернуть; если корзина выключена — насовсем); false —
// насовсем (после переноса карточки).
export function deleteCard(ref: CardRef, images: string[] = [], toTrash = true) {
  const file = files.get(refKey(ref));
  const root = scopeRoot(ref.scope);
  if (!file || !root) return;
  if (toTrash) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    discard(root, [rel, ...images], { title: cards.get(refKey(ref))?.name ?? path.basename(file, '.json'), kind: 'card' });
  } else {
    fs.rmSync(file, { force: true });
    for (const rel of images) removeImage(ref.scope, rel);
  }
  reload(ref.scope);
  changed();
}

// Перечитать карточки хранилища и библиотеки (например, после возврата из корзины).
export function reloadCards() {
  reload('library');
  reload('vault');
  changed();
}

// Картинка «принадлежит карточкам»: лежит в images/ библиотеки или в папке бестиария хранилища,
// и ею не пользуется ни одна карточка, кроме except. Только такие приложение удаляет само.
// anyCardFolder — годится и папка персонажей (для картинок, которые приложение только что туда скопировало;
// портреты в characters — обычно файлы пользователя, вместе с карточкой они не удаляются).
function disposable(scope: CardScope, rel: string, except?: CardRef, anyCardFolder = false): boolean {
  const folders = anyCardFolder ? cardFolders() : bestiaryFolders();
  const inLibrary = scope !== 'vault';
  const inPlace = inLibrary ? rel.startsWith('images/') : folders.some((f) => rel.startsWith(f + '/'));
  if (!inPlace) return false;
  // Картинками библиотеки пользуются и её карточки, и встроенные (их портреты).
  const skip = except && refKey(except);
  const same = (key: string) => (inLibrary ? key.startsWith('library:') || key.startsWith('srd:') : key.startsWith('vault:'));
  for (const [key, c] of cards) {
    if (key !== skip && same(key) && c.portraits.includes(rel)) return false;
  }
  return true;
}

function removeImage(scope: CardScope, rel: string) {
  const abs = imageFile(scope, rel);
  if (abs && fs.existsSync(abs)) fs.rmSync(abs);
}

// Картинки карточки, которые можно удалить вместе с ней.
export const ownImages = (ref: CardRef): string[] =>
  (getCard(ref)?.portraits ?? []).filter((p) => disposable(ref.scope, p, ref));

// Убирает картинки, скопированные для черновика, который не сохранили (или из которого их убрали),
// если ими никто не пользуется.
// ownedOnly — только из библиотеки и папок бестиария (картинка могла быть файлом пользователя в characters).
export function discardImages(scope: CardScope, rels: string[], ownedOnly = false) {
  for (const rel of rels) if (disposable(scope, rel, undefined, !ownedOnly)) removeImage(scope, rel);
}

// Папка, куда класть картинки карточки: в библиотеке — images/, в хранилище — папка карточки.
function imagesDir(scope: CardScope, folder?: string): { abs: string; rel: string } | null {
  if (scope === 'library' && libraryRoot) return { abs: path.join(libraryRoot, 'images'), rel: 'images' };
  const abs = scope === 'vault' && folder !== undefined ? inside(vaultRoot, folder) : null;
  return abs ? { abs, rel: folder! } : null;
}

// Добавляет картинку к карточке: копирует файл в папку картинок. Возвращает путь от корня места хранения.
// Картинка хранилища для карточки хранилища не копируется — достаточно её пути.
// data — картинка из буфера обмена (имя и содержимое).
export function importCardImage(
  scope: CardScope,
  src: { file?: string; vaultPath?: string; data?: { name: string; data: Buffer } },
  folder?: string
): string | null {
  if (scope === 'vault' && src.vaultPath) return src.vaultPath;
  const dir = imagesDir(scope, folder);
  if (!dir) return null;
  if (src.data) {
    fs.mkdirSync(dir.abs, { recursive: true });
    const name = freeName(dir.abs, src.data.name);
    fs.writeFileSync(path.join(dir.abs, name), src.data.data, { flag: 'wx' });
    return dir.rel ? `${dir.rel}/${name}` : name;
  }
  const from = src.file ?? (src.vaultPath ? inside(vaultRoot, src.vaultPath) : null);
  if (!from || !fs.existsSync(from)) return null;
  fs.mkdirSync(dir.abs, { recursive: true });
  const name = freeName(dir.abs, path.basename(from));
  fs.copyFileSync(from, path.join(dir.abs, name), fs.constants.COPYFILE_EXCL);
  return dir.rel ? `${dir.rel}/${name}` : name;
}

// Файл библиотеки по пути от её корня (для протокола sg-asset://l/…). null — вне библиотеки.
export const resolveInLibrary = (rel: string) => {
  const abs = inside(libraryRoot, rel);
  return abs === libraryRoot ? null : abs;
};

const imageFile = (scope: CardScope, rel: string) => inside(scopeRoot(scope), rel);

// Папка карточки хранилища (для картинок с диска при правке существующей карточки).
export const folderOf = (ref: CardRef): string | undefined => {
  const file = files.get(refKey(ref));
  return ref.scope === 'vault' && file && vaultRoot ? toRel(vaultRoot, path.dirname(file)) : undefined;
};

// Черновик копии карточки для другого места (не сохраняется, пока его не сохранят в редакторе).
// Картинки, которых там не будет видно, копируются. Источник (авторство SRD) сохраняется: его требует лицензия.
// copied — картинки, скопированные для черновика: если его не сохранят, их надо убрать (discardImages).
export function copyDraft(ref: CardRef, to: CardScope, folder?: string): { card: Card; copied: string[] } | null {
  const c = getCard(ref);
  if (!c || to === 'srd') return null;
  const copied: string[] = [];
  const portraits =
    scopeRoot(ref.scope) === scopeRoot(to)
      ? [...c.portraits]
      : c.portraits
          .map((p) => {
            const file = imageFile(ref.scope, p);
            const out = file ? importCardImage(to, ref.scope === 'vault' ? { vaultPath: p } : { file }, folder) : null;
            if (out && out !== p) copied.push(out);
            return out;
          })
          .filter((p): p is string => !!p);
  return { card: { ...structuredClone(c), id: '', origin: { id: c.id, relation: 'variant' }, portraits }, copied };
}

// Перенести карточку в другое место (из хранилища в библиотеку, между приключениями). id сохраняется,
// чтобы не терялись ссылки переводов и трекера инициативы.
export function moveCard(ref: CardRef, to: CardScope, folder?: string): CardRef | null {
  const c = getCard(ref);
  const copy = copyDraft(ref, to, folder);
  const dir = targetDir(to, folder);
  if (!c || !copy || !dir) return null;
  const draft = copy.card;
  // Скопированные картинки остались на старом месте — убираем их вместе со старым файлом.
  deleteCard(ref, ref.scope === to ? [] : ownImages(ref), false);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, fileName(dir, c.name));
  writeJsonAtomic(file, { ...draft, origin: c.origin, id: c.id, format: 1 });
  remember(to, file);
  reload(to);
  changed();
  return { scope: to, id: c.id };
}

// ---------- Перенос карточек версии 0.9 ----------
// В 0.9 карточки хранилища лежали в скрытой .scrying-glass/cards/, картинки с диска — в .scrying-glass/images/.
// Теперь они переезжают в видимую папку бестиария в корне хранилища (существующую или новую «monsters»):
// к какому приключению они относятся, приложение не знает, разложить их можно переносом.
// Возвращает true, если что-то перенесено (дерево хранилища надо перечитать).
export function migrateHiddenCards(root: string, dataDir: string, tree: VaultFolder | null): boolean {
  const oldDir = path.join(root, dataDir, 'cards');
  const list = jsonFiles(oldDir);
  if (!list.length) return false;
  const folder = tree?.folders.find((f) => folderRole(f.name) === 'bestiary')?.path ?? roleNames().bestiary[0]!;
  const dir = inside(root, folder)!;
  fs.mkdirSync(dir, { recursive: true });
  const oldImages = `${dataDir}/images/`;
  for (const file of list) {
    try {
      const c = JSON.parse(fs.readFileSync(file, 'utf8')) as Card;
      const portraits = (c.portraits ?? []).map((p) => {
        if (!p.startsWith(oldImages)) return p;
        const src = inside(root, p);
        if (!src || !fs.existsSync(src)) return p;
        const name = freeName(dir, path.basename(src));
        fs.renameSync(src, path.join(dir, name));
        return `${folder}/${name}`;
      });
      const id = validId(c.id) ? c.id : path.basename(file, '.json');
      writeJsonAtomic(path.join(dir, fileName(dir, c.name || id)), { ...c, id, portraits });
      fs.rmSync(file);
    } catch (e) {
      console.error('Could not move a card', file, e);
    }
  }
  for (const d of [oldDir, path.join(root, dataDir, 'images')]) {
    try {
      fs.rmdirSync(d); // только если опустела
    } catch {
      /* остались чужие файлы — пусть лежат */
    }
  }
  return true;
}

// ---------- Импорт и экспорт ----------
//
// Файл обмена — один JSON: карточки вместе с картинками, чтобы его можно было переслать одним вложением.
//   { "scryingGlass": "cards", "version": 1, "cards": [ … ], "images": { "<имя>": "data:image/png;base64,…" } }
// Портреты карточек в файле — имена из images. Импортировать можно и одиночный файл карточки.

const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
};
const EXT = Object.fromEntries(Object.entries(MIME).map(([ext, mime]) => [mime, ext]));

interface Bundle {
  scryingGlass: 'cards';
  version: 1;
  cards: Card[];
  images: Record<string, string>;
}

export function exportCards(refs: CardRef[], file: string): number {
  const bundle: Bundle = { scryingGlass: 'cards', version: 1, cards: [], images: {} };
  const used = new Set<string>();
  for (const ref of refs) {
    const c = getCard(ref);
    if (!c) continue;
    const portraits: string[] = [];
    for (const p of c.portraits) {
      const abs = imageFile(ref.scope, p);
      const mime = abs && MIME[path.extname(abs).toLowerCase()];
      if (!abs || !mime || !fs.existsSync(abs)) continue;
      // Имя картинки в файле: исходное, при совпадении — с номером.
      let name = path.basename(abs);
      for (let i = 2; used.has(name); i++) name = `${path.basename(abs, path.extname(abs))} (${i})${path.extname(abs)}`;
      used.add(name);
      bundle.images[name] = `data:${mime};base64,${fs.readFileSync(abs).toString('base64')}`;
      portraits.push(name);
    }
    bundle.cards.push({ ...c, portraits });
  }
  writeJsonAtomic(file, bundle);
  return bundle.cards.length;
}

function readImport(file: string): Bundle {
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Bundle> & Partial<Card>;
  if (data.scryingGlass === 'cards' && Array.isArray(data.cards)) return { ...data, cards: data.cards.map(upgradeCard), images: data.images ?? {} } as Bundle;
  // Одиночная карточка: картинок при ней нет.
  if (typeof data.name === 'string' && data.stats !== undefined) {
    return { scryingGlass: 'cards', version: 1, cards: [upgradeCard({ ...(data as Card), portraits: [] })], images: {} };
  }
  throw new Error(t('core.notCards'));
}

// Importers of characters from other services — the systems' (SystemPlugin.importers; D&D: Long Story Short).
// Packs can be installed and removed while the app is running.
const importers = (): CardImporter[] => [
  ...PLUGINS.flatMap(p => p.importers ?? []), ...systems.flatMap(s => s.importers ?? []),
];
const importerOf = (id: string) => importers().find((i) => i.id === id);
const importerFor = (json: unknown) => importers().find((i) => i.detect(json));

// An importer's data (LSS: spell numbers → names) — a file of the library that the GM's account fills; not in the
// app's repository.
const tableFile = (imp: CardImporter) => (libraryRoot && imp.table ? path.join(libraryRoot, imp.table.file) : null);
function importerTable(imp: CardImporter): Record<string, unknown> {
  const file = tableFile(imp);
  try {
    return file ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
// The whole table (the window: D&D's spell links know LSS's own names); windows hear `importers:tableChanged`.
export const importerTableOf = (id: string) => {
  const imp = importerOf(id);
  return imp ? importerTable(imp) : {};
};
const tableChanged = (id: string) => {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('importers:tableChanged', id);
};
export const importerTableSize = (id: string) => {
  const imp = importerOf(id);
  return imp ? Object.keys(importerTable(imp)).length : 0;
};
// What the GM's account brings into the table (CardImporter.account): the given requests, answers through
// table.collect. Signed out, offline, the service changed — the table stays as it is (errors — in the answer).
async function fetchIntoTable(imp: CardImporter, urls: string[]): Promise<{ before: number; total: number; errors: string[] }> {
  const file = tableFile(imp);
  const table = importerTable(imp);
  const before = Object.keys(table).length;
  const errors: string[] = [];
  if (!imp.table || !imp.account || !file || !urls.length) return { before, total: before, errors };
  try {
    const token = await accountToken(imp.id, imp.account);
    if (!token) return { before, total: before, errors: [t('core.signedOut', { source: imp.title })] };
    for (const url of urls) {
      try {
        const found = imp.table.collect(await accountFetch(token, url));
        if (found) Object.assign(table, found);
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  }
  if (Object.keys(table).length !== before) {
    writeJsonAtomic(file, table);
    tableChanged(imp.id);
  }
  return { before, total: Object.keys(table).length, errors };
}
// Before reading an export: what it needs and the table lacks (LSS: spells by number, players' own ones too).
async function topUp(imp: CardImporter, raw: unknown) {
  if (!imp.account?.wanted) return;
  const urls = imp.account.wanted(raw, importerTable(imp));
  if (urls.length) await fetchIntoTable(imp, urls);
}
// The whole table from the account (LSS: the Grimoire of both editions).
export async function fetchImporterTable(id: string) {
  const imp = importerOf(id);
  if (!imp?.account?.everything) return null;
  return fetchIntoTable(imp, imp.account.everything);
}
export const importerAccount = (id: string) => {
  const imp = importerOf(id);
  return imp?.account ? { imp, account: imp.account } : null;
};

export function clearImporterTable(id: string) {
  const imp = importerOf(id);
  const file = imp && tableFile(imp);
  if (file) fs.rmSync(file, { force: true });
  tableChanged(id);
}
export const importerDialog = (id: string) => {
  const imp = importerOf(id);
  return imp && { title: imp.fileTitle, filter: imp.filter };
};

// An export file read by its importer (the given one, else the one that knows it).
function readExportNow(file: string, id?: string): ImportPreview & { importer: string } {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const imp = id ? importerOf(id) : importerFor(raw);
  if (!imp || !imp.detect(raw)) throw new Error(t('core.notExport'));
  return { ...imp.read(raw, importerTable(imp)), importer: imp.id };
}
// The same, first asking the GM's account for what the table lacks.
export async function readExport(file: string, id?: string): Promise<ImportPreview & { importer: string }> {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const imp = id ? importerOf(id) : importerFor(raw);
  if (imp?.detect(raw)) await topUp(imp, raw);
  return readExportNow(file, id);
}

// Characters straight from the GM's account (CardImporter.account.characters): the API's answer is written as an
// export file into a temp folder and goes the way of a file (readExport, importCards, updateFromExport) — the spell
// top-up, the match with a card, «What changed». The list's answers are kept for the import that follows it.
const fromList = new Map<string, unknown>();
const accountExportDir = () => path.join(app.getPath('temp'), 'scrying-glass-import');

function accountError(imp: CardImporter, e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === 'account:401') return t('core.signedOut', { source: imp.title });
  if (msg === 'account:403' || msg === 'account:404') return t('core.noAccess', { source: imp.title });
  return msg;
}

async function accountOf(id: string) {
  const imp = importerOf(id);
  const chars = imp?.account?.characters;
  if (!imp?.account || !chars) throw new Error(t('core.notExport'));
  const token = await accountToken(imp.id, imp.account);
  if (!token) throw new Error(t('core.signedOut', { source: imp.title }));
  return { imp, chars, token };
}

// The badge and repeated imports use the same adventure boundary.
function inImportArea(folder: string | undefined, target: string | undefined, adventure: string | null) {
  return !!folder && (adventure ? folder.startsWith(adventure + '/') : folder === target);
}

export async function accountCharacters(id: string, adventure: string | null = null, folder?: string): Promise<{ rows: AccountCharacter[]; error?: string }> {
  try {
    const { imp, chars, token } = await accountOf(id);
    let answer: unknown;
    try {
      answer = await accountFetch(token, chars.list);
    } catch (e) {
      return { rows: [], error: accountError(imp, e) };
    }
    const linked = new Set(listCards().filter(c => c.kind === 'character' && c.ref.scope === 'vault' &&
      inImportArea(c.folder, folder, adventure)).map(c => importId(c, imp.id)).filter(Boolean));
    return {
      rows: chars.rows(answer).map(({ raw, ...row }) => {
        fromList.set(`${imp.id}:${row.id}`, raw);
        return { ...row, card: linked.has(row.id) };
      }),
    };
  } catch (e) {
    return { rows: [], error: e instanceof Error ? e.message : String(e) };
  }
}

// One character (an id from the list or a link to its page) as an export file; its path. `fresh` — ask the API even
// when the list has just brought it. Errors — exceptions with the text for the GM.
export async function accountExport(id: string, link: string, fresh = false): Promise<string> {
  const { imp, chars, token } = await accountOf(id);
  const charId = chars.idOf(link);
  if (!charId) throw new Error(t('core.badLink', { source: imp.title }));
  let answer = fresh ? undefined : fromList.get(`${imp.id}:${charId}`);
  if (answer === undefined) {
    try {
      answer = await accountFetch(token, chars.item(charId));
    } catch (e) {
      throw new Error(accountError(imp, e));
    }
  }
  const json = chars.asExport(answer);
  if (!json || !imp.detect(json)) throw new Error(t('core.notExport'));
  const dir = accountExportDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${imp.id}-${charId}.json`);
  writeJsonAtomic(file, json);
  return file;
}

// An export of another family's importer while the adventure plays `system` (a D&D character in «The Nineties»):
// the text why it does not fit, null — it fits (or no system given).
function wrongSystem(imp: CardImporter, system?: string): string | null {
  if (!system || importersOf(system).some((i) => i.id === imp.id)) return null;
  const here = systems.find((s) => s.id === system)?.title ?? system;
  return t('core.wrongSystem', { source: imp.title, here });
}

// A character's JSON copied in another service (Pathbuilder's «Export JSON», an LSS export opened as text) as an
// export file; its path. Not JSON or no importer knows it — an exception with the text for the GM.
export async function clipboardExport(system?: string): Promise<string> {
  const text = (await clipboardText())?.trim();
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  const imp = json ? importerFor(json) : undefined;
  if (!imp) throw new Error(t('core.noCharacterInClipboard'));
  const wrong = wrongSystem(imp, system);
  if (wrong) throw new Error(wrong);
  const dir = accountExportDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `clipboard-${Date.now()}.json`);
  writeJsonAtomic(file, json);
  return file;
}

// Links of a card to its character in the service: the id and the page.
function linked(imp: CardImporter, id: string | null, links?: Card['links']): Pick<Card, 'links' | 'source'> {
  if (!id) return {};
  return { links: { ...links, [imp.id]: id }, source: { title: imp.title, ...(imp.url ? { url: imp.url(id) } : {}) } };
}

// Prefer an exact ID in the destination folder, then elsewhere in this adventure.
// A name is a fallback only inside the destination and never overrides a conflicting LSS ID.
function exportMatch(imp: CardImporter, r: ImportedCard, to: CardScope, dir: string, adventure: string | null): CardRef | null {
  let byId: CardRef | null = null;
  let detached: CardRef | null = null;
  let byName: CardRef | null = null;
  const lss = imp.id === 'lss';
  const target = to === 'vault' && vaultRoot ? toRel(vaultRoot, dir) : undefined;
  for (const [key, c] of cards) {
    if (!key.startsWith(to + ':') || c.kind !== 'character') continue;
    const file = files.get(key);
    if (!file) continue;
    const sameFolder = path.dirname(file) === dir;
    if (lss && (c.system !== r.system || (to === 'vault' && !inImportArea(toRel(vaultRoot!, path.dirname(file)), target, adventure)))) continue;
    const ref = { scope: to, id: c.id };
    const id = importId(c, imp.id);
    if (r.linkId && id === r.linkId) {
      if (lss && c.roomDetached) {
        detached ??= ref;
        continue;
      }
      if (sameFolder || !lss) return ref;
      byId ??= ref;
    } else if (sameFolder && !(lss && id && r.linkId) && c.name.trim().toLowerCase() === r.name.trim().toLowerCase()) {
      byName ??= ref;
    }
  }
  return byId ?? detached ?? byName;
}

// Обновить карточку персонажа из экспорта: лист, имя и система — новые (или то, что мастер выбрал из изменений:
// merged), портреты, заметки, теги, сторона — прежние. Прежняя версия файла уходит в корзину приложения (если она
// включена), её можно вернуть.
export function updateFromExport(ref: CardRef, file: string, importer: string, merged?: { name: string; system: string; stats: unknown }): CardRef | null {
  const imp = importerOf(importer);
  if (!imp) return null;
  // The window has read the export already (readExport, with the account): the table is as full as it gets.
  const r = { ...readExportNow(file, importer), ...merged };
  const key = refKey(ref);
  const old = cards.get(key);
  const out = files.get(key);
  const root = scopeRoot(ref.scope);
  if (!old || !out || !root || ref.scope === 'srd') return null;
  if (imp.id === 'lss' && r.linkId &&
      [old.roomCharacter, old.links?.['lss']].some(id => id && id !== r.linkId)) {
    throw new Error(t('core.lssMismatch'));
  }
  let stats = r.stats;
  if (imp.keepStats?.length && old.system === r.system && old.stats && typeof old.stats === 'object' && stats && typeof stats === 'object') {
    const local = old.stats as Record<string, unknown>;
    const kept = imp.keepStats.filter((k) => Object.hasOwn(local, k)).map((k) => [k, local[k]]);
    if (kept.length) stats = { ...stats, ...Object.fromEntries(kept) };
  }
  const card: Card = { ...old, format: 1, name: r.name, system: r.system, stats, ...linked(imp, r.linkId ?? old.links?.[imp.id] ?? null, old.links) };
  const rel = path.relative(root, out).split(path.sep).join('/');
  discard(root, [rel], { title: t('core.beforeImport', { name: old.name, source: imp.title }), kind: 'card' });
  writeJsonAtomic(out, card);
  remember(ref.scope, out);
  reload(ref.scope);
  changed();
  return ref;
}

// Персонаж из экспорта — новая карточка. Аватар из сервиса становится её портретом.
async function importCharacter(imp: CardImporter, r: ImportedCard, to: CardScope, dir: string, imgDir: { abs: string; rel: string }, detached: boolean) {
  const portraits: string[] = [];
  if (r.avatarUrl) {
    try {
      const res = await fetch(r.avatarUrl);
      if (res.ok) {
        fs.mkdirSync(imgDir.abs, { recursive: true });
        const name = freeName(imgDir.abs, `${r.name.replace(/[/\\:*?"<>|]+/g, ' ').trim() || t('core.name.portrait')}.jpg`);
        fs.writeFileSync(path.join(imgDir.abs, name), Buffer.from(await res.arrayBuffer()));
        portraits.push(imgDir.rel ? `${imgDir.rel}/${name}` : name);
      }
    } catch {
      /* без интернета — без портрета */
    }
  }
  const id = newId(to, r.name);
  const card: Card = {
    format: 1, id, kind: 'character', system: r.system, lang: r.lang ?? 'ru', name: r.name, side: 'party', portraits, tags: [], notes: '',
    stats: r.stats,
    ...linked(imp, r.linkId),
    ...(detached ? { roomDetached: true } : {}),
  };
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, fileName(dir, r.name));
  writeJsonAtomic(out, card);
  remember(to, out);
  files.set(refKey({ scope: to, id }), out);
  cards.set(refKey({ scope: to, id }), card);
}

// Импортирует файлы в библиотеку или папку хранилища: файлы обмена Scrying Glass, одиночные карточки и экспорт
// персонажей из других сервисов (импортёры систем). Карточки добавляются как новые (существующие не
// перезаписываются). Персонаж, у которого в этом месте уже есть карточка (см. exportMatch), не импортируется, а
// возвращается в matches: окно покажет, что изменилось, и спросит — обновить её или создать новую (asNew — сразу
// новые, без вопроса).
export async function importCards(
  list: string[],
  to: CardScope,
  folder?: string,
  asNew = false,
  // The adventure's system: an export of another system's importer is not taken (see wrongSystem).
  system?: string,
  adventure: string | null = null
): Promise<{ count: number; errors: string[]; matches: ImportMatch[]; refs: CardRef[] }> {
  const dir = targetDir(to, folder);
  const imgDir = imagesDir(to, folder);
  const matches: ImportMatch[] = [];
  // The cards made (a bestiary of the Community remembers them to replace on an update).
  const refs: CardRef[] = [];
  if (to === 'srd' || !dir || !imgDir) return { count: 0, errors: [t('core.nowhere')], matches, refs };
  let count = 0;
  const errors: string[] = [];
  for (const file of list) {
    let bundle: Bundle;
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const imp = importerFor(raw);
      if (imp) {
        const wrong = wrongSystem(imp, system);
        if (wrong) {
          errors.push(`${path.basename(file)}: ${wrong}`);
          continue;
        }
        await topUp(imp, raw);
        const r = imp.read(raw, importerTable(imp));
        const ref = exportMatch(imp, r, to, dir, adventure);
        if (ref && !asNew) matches.push({ file, ref, importer: imp.id });
        else {
          // A deliberate second copy must not receive the same live combat commands.
          const original = ref && cards.get(refKey(ref));
          const detached = !!(to === 'vault' && imp.id === 'lss' && r.linkId && original && importId(original, imp.id) === r.linkId);
          await importCharacter(imp, r, to, dir, imgDir, detached);
          count++;
          errors.push(...r.warnings.map((w) => `${t('common.quote', { text: r.name })}: ${w}`));
        }
        continue;
      }
      bundle = readImport(file);
    } catch (e) {
      errors.push(`${path.basename(file)}: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    // Картинки: каждая пишется один раз, даже если она у нескольких карточек.
    const saved = new Map<string, string>();
    const image = (name: string): string | null => {
      if (saved.has(name)) return saved.get(name)!;
      const m = /^data:([\w/+.-]+);base64,(.*)$/s.exec(bundle.images[name] ?? '');
      const ext = m && EXT[m[1]!];
      if (!m || !ext) return null;
      fs.mkdirSync(imgDir.abs, { recursive: true });
      const base = path.basename(name, path.extname(name)).replace(/[/\\:]/g, '_') || 'image';
      const name2 = freeName(imgDir.abs, base + ext);
      fs.writeFileSync(path.join(imgDir.abs, name2), Buffer.from(m[2]!, 'base64'));
      const rel = imgDir.rel ? `${imgDir.rel}/${name2}` : name2;
      saved.set(name, rel);
      return rel;
    };
    // Новые id: старые могли совпасть с уже существующими карточками.
    const ids = new Map<string, string>();
    for (const c of bundle.cards) {
      if (typeof c?.name !== 'string' || c.stats === undefined) continue;
      const id = newId(to, c.name);
      ids.set(c.id, id);
      cards.set(refKey({ scope: to, id }), c); // занять id до записи, чтобы newId не повторился
    }
    fs.mkdirSync(dir, { recursive: true });
    for (const c of bundle.cards) {
      const id = ids.get(c.id);
      if (!id) continue;
      const origin = c.origin && { ...c.origin, id: ids.get(c.origin.id) ?? c.origin.id };
      const card: Card = {
        ...c,
        format: 1,
        id,
        ...(origin ? { origin } : {}),
        portraits: (c.portraits ?? []).map(image).filter((p): p is string => !!p),
        tags: c.tags ?? [],
        notes: c.notes ?? '',
      };
      const out = path.join(dir, fileName(dir, c.name));
      writeJsonAtomic(out, card);
      remember(to, out);
      refs.push({ scope: to, id });
      count++;
    }
  }
  reload(to);
  changed();
  return { count, errors, matches, refs };
}

// Карточки места хранения целиком (для экспорта библиотеки или карточек хранилища; folder — одной папки).
export const cardsOf = (scope: CardScope, folder?: string): CardRef[] =>
  listCards()
    .filter((c) => c.ref.scope === scope && (folder === undefined || c.folder === folder))
    .map((c) => c.ref);
