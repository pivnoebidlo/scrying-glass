// Бестиарий в окне управления: краткий список карточек из ядра, фильтры и выбранная карточка.
// Фильтры запоминаются между запусками (в окне, не в хранилище).
import { locale, t } from '../../../renderer/lib/i18n.svelte';
import type { Card, CardKind, CardRef, CardScope, CardSummary, ImportPreview } from '../../../shared/cards';
import { importId, defaultSide, imageScope, langName, sameRef } from '../../../shared/cards';
import { openTab } from '../../../renderer/lib/nav';
import { store } from '../../../renderer/lib/store.svelte';
import { currentSystem, inCurrentFamily, roleFolderHere, visibleIn } from '../../../shared/adventures';
import { dirname, folderRole, roleNames } from '../../../shared/vault';
import { importersOf, systemOf } from '../../../systems';

const KEY = 'sg.bestiary';

interface Filters {
  search: string;
  // 'all' (все системы семейства приключения) или id системы. Карточки других семейств не видны.
  system: string;
  // Язык, который показывать в первую очередь: у переведённых карточек видна только одна версия.
  // 'all' — все версии подряд.
  lang: string;
  // 'all', 'srd', 'library', 'vault' (всё хранилище) или 'vault:<папка бестиария>'.
  scope: string;
  // 'all', 'monster' или 'npc'.
  kind: string;
}

function load(): Partial<Filters> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}

// Место для своей карточки: библиотека или папка бестиария в хранилище (путь внутри хранилища).
export type Place = { scope: 'library'; folder?: undefined } | { scope: 'vault'; folder: string };

export const placeOf = (c: CardSummary | undefined): Place | null =>
  c?.ref.scope === 'library'
    ? { scope: 'library' }
    : c?.ref.scope === 'vault' && c.folder !== undefined
      ? { scope: 'vault', folder: c.folder }
      : null;

export const samePlace = (a: Place | null | undefined, b: Place | null | undefined) =>
  !!a && !!b && a.scope === b.scope && a.folder === b.folder;

// Открытая в редакторе карточка. original — что правим (null — новая или копия). folder — папка бестиария
// для карточки хранилища (туда же ложатся картинки с диска).
export interface Draft {
  fromCharacters?: boolean;
  scope: CardScope;
  folder?: string;
  card: Card;
  original: CardRef | null;
  // Картинки, которые приложение скопировало для этого черновика: если их не сохранят, они удаляются.
  copied: string[];
}

// Запрос «где хранить?» — окно выбора места (PlacePicker) показывается, пока он есть.
// Персонаж из экспорта другого сервиса, у которого уже есть карточка: окно системы «Что изменилось»
// (SystemUi.importUpdate) показывает, что изменилось, и ждёт решения. import — спросили при импорте (можно и создать
// новую карточку), иначе — «Обновить из…» у карточки. update — с итогом, собранным из выбранных изменений (merged;
// нет — всё из файла).
export type ImportMerged = { name: string; system: string; stats: unknown };
export type ImportChoice = { kind: 'update'; merged?: ImportMerged } | { kind: 'new' } | { kind: 'cancel' };
export interface ImportRequest {
  target: CardRef;
  current: Card;
  next: ImportPreview;
  import: boolean;
  resolve(c: ImportChoice): void;
}

export interface PlaceRequest {
  title: string;
  action: string;
  // Можно ли выбрать библиотеку.
  library: boolean;
  // Текущее место карточки (при переносе его выбрать нельзя).
  exclude?: Place | null;
  resolve(p: Place | null): void;
}

// Карточку превращаем в аккуратный файл: пустые необязательные поля не сохраняем. Обязательные строки
// (тип, мировоззрение, языки, тексты) остаются даже пустыми.
const OPTIONAL = new Set(['acNote', 'hpFormula', 'gear', 'uses', 'description']);

function clean(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (x === undefined || x === null || (x === '' && OPTIONAL.has(k))) continue;
      out[k] = clean(x);
    }
    return out;
  }
  return v;
}

const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const fold = (s: string) => s.normalize('NFC').toLowerCase().replace(/ё/g, 'е');

// Оригинал и его переводы — одна группа, даже если перевод лежит в другом месте (перевод SRD-монстра
// в библиотеке). id карточек разных мест не пересекаются: у встроенных приставка srd51-/srd52-,
// у своих — случайный хвост.
export const groupId = (c: CardSummary) => (c.origin?.relation === 'translation' ? c.origin.id : c.ref.id);

class Bestiary {
  all = $state.raw<CardSummary[]>([]);
  // raw: ссылка уходит в ядро через IPC, а реактивный прокси туда не передать.
  selected = $state.raw<CardRef | null>(null);
  // Карточка в выдвижной панели (CardDrawer): открывается откуда угодно, не уводя со своей вкладки.
  peeked = $state.raw<CardRef | null>(null);
  // The search starts empty on every launch; other filters are remembered. lang '' — the interface language.
  filters = $state<Filters>({ system: 'all', lang: '', scope: 'all', kind: 'all', ...load(), search: '' });
  // Language of the cards shown: the chosen one, 'all' or the interface language.
  // The language chosen (or the interface's) — if the cards of the adventure's system have it; else theirs: a
  // bestiary in one language (Pathfinder, English only) is shown in it, not as a «Russian» list of English cards.
  get lang() {
    const want = this.filters.lang || locale.lang;
    const have = this.familyLangs;
    if (want === 'all' || !have.length || have.includes(want)) return want;
    return have.includes('en') ? 'en' : have[0]!;
  }
  // Меняется при каждом обновлении карточек в ядре: выбранную надо перечитать.
  rev = $state(0);
  draft = $state<Draft | null>(null);
  // Where the editor is shown: the Cards tab, or a supplement's page on the Adventures tab (while it is open there —
  // a card is made and edited without leaving it).
  host = $state<'bestiary' | 'adventures'>('bestiary');
  placeRequest = $state.raw<PlaceRequest | null>(null);
  importRequest = $state.raw<ImportRequest | null>(null);
  // The window «Characters from <service>» (the GM's account of an importer: LSS) — open while set.
  accountImport = $state.raw<{ importer: string } | null>(null);
  // Снимок черновика при открытии: есть ли несохранённые изменения.
  draftStart = '';
  // Файл карточки, открытой в редакторе, изменили снаружи (в другой программе): новая версия с диска
  // или 'deleted' — файл удалили. Редактор предлагает загрузить её или оставить свои правки.
  external = $state.raw<Card | 'deleted' | null>(null);
  private saving = false;

  // Все версии одной карточки: оригинал и переводы.
  groups = $derived.by(() => {
    const m = new Map<string, CardSummary[]>();
    for (const c of this.all) {
      const k = groupId(c);
      m.set(k, [...(m.get(k) ?? []), c]);
    }
    return m;
  });

  // Языки, на которых есть карточки (для фильтра).
  langs = $derived([...new Set(this.all.map((c) => c.lang))].sort((a, b) => (a === 'ru' ? -1 : b === 'ru' ? 1 : a.localeCompare(b))));
  // The languages of the cards of the adventure's system (the filter offers these).
  familyLangs = $derived(this.langs.filter((l) => this.all.some((c) => c.lang === l && inCurrentFamily(store.state.adventures, c.system))));

  visible = $derived.by(() => {
    const f = this.filters;
    const q = fold(f.search.trim());
    const out: CardSummary[] = [];
    for (const group of this.groups.values()) {
      // Built-in cards exist for D&D and Mausritter: in a system without them the «SRD» filter shows everything.
      const srdNone = f.scope === 'srd' && !this.all.some((c) => c.ref.scope === 'srd' && inCurrentFamily(store.state.adventures, c.system));
      const inScope = (c: CardSummary) =>
        f.scope === 'all' || srdNone || c.ref.scope === f.scope || (f.scope.startsWith('vault:') && c.ref.scope === 'vault' && c.folder === f.scope.slice(6));
      // Карточки хранилища — только текущего приключения и общие.
      const adv = store.state.adventures;
      const inAdventure = (c: CardSummary) => c.ref.scope !== 'vault' || c.folder === undefined || visibleIn(adv, c.folder);
      const system = (c: CardSummary) => inCurrentFamily(adv, c.system) && (f.system === 'all' || c.system === f.system || !inCurrentFamily(adv, f.system));
      const members = group.filter((c) => system(c) && (f.kind === 'all' || c.kind === f.kind) && inScope(c) && inAdventure(c));
      if (!members.length) continue;
      // Ищем по всем версиям: «goblin» найдёт и «Гоблина».
      if (q && !group.some((c) => fold(c.name).includes(q))) continue;
      if (this.lang === 'all') out.push(...members);
      else out.push(members.find((c) => c.lang === this.lang) ?? members.find((c) => !c.origin) ?? members[0]!);
    }
    return out.sort((a, b) => collator.compare(a.name, b.name));
  });

  // Все версии карточки (оригинал и переводы) — для переключателя языка. Оригинал первым, переводы — по языку.
  versionsOf(ref: CardRef): CardSummary[] {
    const cur = this.all.find((c) => sameRef(c.ref, ref));
    const list = cur ? (this.groups.get(groupId(cur)) ?? [cur]) : [];
    return [...list].sort((a, b) => Number(!!a.origin) - Number(!!b.origin) || langName(a.lang).localeCompare(langName(b.lang)));
  }

  select(ref: CardRef | null) {
    this.selected = ref && { scope: ref.scope, id: ref.id };
  }

  // A card by name (any of names, case-insensitive) for a [[link]]: the adventure's system first, then any.
  named(names: string | string[]): CardSummary | undefined {
    const keys = (Array.isArray(names) ? names : [names]).map((n) => n.trim().toLowerCase());
    const hits = this.all.filter((c) => keys.includes(c.name.toLowerCase()));
    // Editions of a family share names: the adventure's own edition first.
    return hits.find((c) => c.system === currentSystem(store.state.adventures)) ?? hits.find((c) => inCurrentFamily(store.state.adventures, c.system)) ?? hits[0];
  }

  // Показать карточку в выдвижной панели — из «Персонажей», «Файлов», трекера инициативы. Повторное нажатие на ту же
  // кнопку закрывает панель (в том числе если в ней переключили язык карточки).
  show(ref: CardRef) {
    const open = this.peeked;
    if (open && (sameRef(open, ref) || this.versionsOf(ref).some((c) => sameRef(c.ref, open)))) {
      this.peeked = null;
      return;
    }
    this.peeked = { scope: ref.scope, id: ref.id };
  }

  // Открыть карточку во вкладке бестиария (из выдвижной панели — «Во вкладке»).
  openInBestiary(ref: CardRef) {
    this.select(ref);
    this.peeked = null;
    openTab('bestiary');
  }

  // ---------- Редактор ----------

  // Редактор живёт во вкладке бестиария: открываем её, выдвижную панель закрываем.
  private open(d: Omit<Draft, 'copied'> & { copied?: string[] }) {
    this.draft = { ...d, copied: d.copied ?? [] };
    this.draftStart = JSON.stringify(d.card);
    this.external = null;
    this.peeked = null;
    openTab(this.host);
  }

  get dirty() {
    return !!this.draft && JSON.stringify(this.draft.card) !== this.draftStart;
  }

  // Спросить, где хранить карточку. null — передумали.
  choosePlace(opts: Omit<PlaceRequest, 'resolve'>): Promise<Place | null> {
    return new Promise((resolve) => {
      this.placeRequest = {
        ...opts,
        resolve: (p) => {
          this.placeRequest = null;
          resolve(p);
        },
      };
    });
  }

  private askImport(req: Omit<ImportRequest, 'resolve'>): Promise<ImportChoice> {
    return new Promise((resolve) => {
      this.importRequest = {
        ...req,
        resolve: (c) => {
          this.importRequest = null;
          resolve(c);
        },
      };
    });
  }

  // «Обновить из…» (importer — the system's importer: LSS): the character's sheet straight from the GM's account when
  // the card is linked to it and the GM is signed in, else a fresh export file — or `from: 'clipboard'`, the JSON copied
  // in the service; then «What changed» and the update. A message about the result or null — changed their mind.
  async updateFromExport(ref: CardRef, importer: string, source: string, from: 'auto' | 'file' | 'clipboard' = 'auto'): Promise<string | null> {
    const current = await window.api.getCard($state.snapshot(ref));
    if (!current) return null;
    let picked;
    try {
      const linked = importId(current, importer);
      const viaAccount = from === 'auto' && linked && importersOf(current.system).find((i) => i.id === importer)?.account?.characters && (await window.api.importerAccount(importer))?.signedIn;
      if (viaAccount) picked = await window.api.accountExport(importer, linked, true);
      else if (from === 'clipboard') {
        const file = await window.api.clipboardExport(current.system);
        picked = { file, preview: await window.api.readExport(file, importer) };
      } else picked = await window.api.pickExport(importer);
    } catch (e) {
      return from === 'clipboard' ? ipcError(e) : t('best.readFailed', { error: ipcError(e) });
    }
    if (!picked) return null;
    const choice = await this.askImport({ target: $state.snapshot(ref), current, next: picked.preview, import: false });
    if (choice.kind !== 'update') return null;
    try {
      if (!await window.api.updateFromExport($state.snapshot(ref), picked.file, importer, choice.merged)) return t('best.readFailed', { error: current.name });
    } catch (e) { return ipcError(e); }
    return t('best.updatedFrom', { name: choice.merged?.name ?? picked.preview.name, source });
  }

  // Система новой карточки: выбранная в фильтре (если она из семейства приключения), иначе — приключения.
  private newSystem() {
    const adv = store.state.adventures;
    const f = this.filters.system;
    return f !== 'all' && inCurrentFamily(adv, f) ? f : currentSystem(adv);
  }

  // Новая карточка: система и язык — из фильтров, если они выбраны.
  // place — куда (например, открытая во «Файлах» папка); без него спросим.
  // prefill — a card started elsewhere (the NPC and mouse generators): name, description, notes, kind and language;
  // a system and its stats block when the generator filled them in.
  async create(at?: Place, prefill?: { name: string; description?: string; notes?: string; kind?: CardKind; lang?: string; system?: string; stats?: unknown }) {
    const place = at ?? (await this.choosePlace({ title: t('best.whereNew'), action: t('best.create'), library: true }));
    if (!place) return;
    const system = prefill?.system ?? this.newSystem();
    const lang = prefill?.lang ?? (this.lang !== 'all' ? this.lang : locale.lang);
    // Вид — по папке: в папке персонажей — NPC, в папке партии — персонаж игрока, иначе монстр.
    const role = place.folder !== undefined ? place.folder.split('/').map(folderRole).filter(Boolean).at(-1) : null;
    const kind = prefill?.kind ?? (role === 'characters' ? 'npc' : role === 'party' ? 'character' : 'monster');
    this.open({
      ...place,
      original: null,
      card: {
        format: 1, id: '', kind, system, lang, name: prefill?.name ?? '', side: defaultSide(kind), portraits: [], tags: [],
        ...(prefill?.description ? { description: prefill.description } : {}),
        notes: prefill?.notes ?? '', stats: prefill?.stats ?? systemOf(system).blank(kind),
      },
    });
    openTab(this.host);
  }

  // Карточка для портрета: ложится рядом с картинкой, картинка — её портрет. В папке партии — лист персонажа
  // игрока, в остальных — карточка NPC.
  // prefill — a stat block made elsewhere (Reshape a stat block from this portrait): its system, language and block.
  createFor(portrait: string, name: string, prefill?: { system: string; lang: string; stats: unknown; description?: string; notes?: string }) {
    const system = prefill?.system ?? this.newSystem();
    const lang = prefill?.lang ?? (this.lang !== 'all' ? this.lang : locale.lang);
    const party = portrait.split('/').some((p) => folderRole(p) === 'party');
    // A stat block is an NPC's even in the party folder: a player's sheet has another shape.
    const kind = party && !prefill ? 'character' : 'npc';
    this.open({
      scope: 'vault',
      folder: dirname(portrait),
      original: null,
      card: {
        format: 1, id: '', kind, system, lang, name, side: party ? 'party' : 'ally', portraits: [portrait], tags: [], notes: prefill?.notes ?? '',
        ...(prefill?.description ? { description: prefill.description } : {}),
        stats: prefill?.stats ?? systemOf(system).blank(kind),
      },
    });
    openTab('bestiary');
  }

  // Своя карточка, у которой эта картинка — один из портретов (основной — в первую очередь).
  cardFor(portrait: string): CardSummary | undefined {
    const own = this.all.filter((c) => c.ref.scope !== 'srd' && c.images.includes(portrait));
    return own.find((c) => c.images[0] === portrait) ?? own[0];
  }

  // Встроенная карточка правится на месте: правка ляжет в библиотеку и заменит её везде (main/cards.ts).
  async edit(ref: CardRef, fromCharacters = false) {
    const c = await window.api.getCard(ref);
    const place = ref.scope === 'srd' ? { scope: 'srd' as const } : placeOf(this.all.find((x) => sameRef(x.ref, ref)));
    if (!c || !place || this.saving || (this.draft && !this.cancel())) return;
    if (fromCharacters) this.select(ref);
    this.open({ ...place, original: ref, card: structuredClone(c), fromCharacters });
  }

  // Убрать правку встроенной карточки (спросит ядро).
  revert(ref: CardRef) {
    return window.api.revertSrdCard(ref);
  }

  // Копия: открывается в редакторе, файл появится при сохранении.
  async copy(ref: CardRef) {
    const place = await this.choosePlace({ title: t('best.whereCopy'), action: t('best.makeCopy').replace('…', ''), library: true });
    if (!place) return;
    const c = await window.api.copyCardDraft(ref, place.scope, place.folder);
    if (c) this.open({ ...place, original: null, card: c.card, copied: c.copied });
  }

  // Перенести карточку в другое место — без копии, ссылки на неё сохраняются.
  async move(ref: CardRef) {
    const exclude = placeOf(this.all.find((x) => sameRef(x.ref, ref)));
    const place = await this.choosePlace({ title: t('best.whereMove'), action: t('best.move').replace('…', ''), library: true, exclude });
    if (!place) return;
    const saved = await window.api.moveCard(ref, place.scope, place.folder);
    if (saved && sameRef(ref, this.peeked)) this.peeked = saved;
    else if (saved) this.select(saved);
    return saved;
  }

  // Перевод на другой язык: копия текущей версии, связанная с оригиналом группы. Перевод встроенной
  // карточки ложится в библиотеку, своей — туда же, где оригинал.
  async translate(ref: CardRef, lang: string) {
    const cur = this.all.find((c) => sameRef(c.ref, ref));
    if (!cur) return;
    const place: Place = placeOf(cur) ?? { scope: 'library' };
    const c = await window.api.copyCardDraft(ref, place.scope, place.folder);
    if (!c) return;
    this.open({ ...place, original: null, card: { ...c.card, lang, origin: { id: groupId(cur), relation: 'translation' } }, copied: c.copied });
  }

  async save(): Promise<boolean> {
    const d = this.draft;
    if (!d || !d.card.name.trim()) return false;
    const card = clean($state.snapshot(d.card)) as Card;
    this.saving = true;
    let ref: CardRef;
    try {
      ref = await window.api.saveCard(d.scope, card, d.folder);
    } finally {
      this.saving = false;
    }
    this.external = null;
    // Картинки, которые добавили и тут же убрали, не нужны.
    const unused = d.copied.filter((p) => !card.portraits.includes(p));
    if (unused.length) await window.api.discardCardImages(imageScope(d.scope), unused);
    this.draft = null;
    this.select(ref);
    return true;
  }

  // Карточки в ядре обновились: не изменился ли файл той, что открыта в редакторе.
  async checkExternal() {
    const d = this.draft;
    if (!d?.original || this.saving) return;
    // Ссылка внутри черновика — реактивный прокси, через IPC его не передать.
    const c = await window.api.getCard($state.snapshot(d.original));
    if (this.draft !== d || this.saving) return;
    if (!c) this.external = 'deleted';
    else if (JSON.stringify(c) !== this.draftStart) this.external = c;
  }

  // Загрузить версию с диска вместо своих правок.
  takeExternal() {
    const d = this.draft;
    const c = this.external;
    if (!d || !c || c === 'deleted') return;
    d.card = structuredClone(c);
    this.draftStart = JSON.stringify(c);
    this.external = null;
  }

  // Оставить свои правки: при сохранении они заменят версию с диска.
  keepMine() {
    if (this.external && this.external !== 'deleted') this.draftStart = JSON.stringify(this.external);
    this.external = null;
  }

  cancel(): boolean {
    if (this.dirty && !confirm(t('best.closeUnsaved'))) return false;
    const d = this.draft;
    if (d?.copied.length) window.api.discardCardImages(imageScope(d.scope), $state.snapshot(d.copied));
    this.draft = null;
    this.external = null;
    return true;
  }

  // ---------- Портреты прямо на странице карточки ----------

  private async writePortraits(ref: CardRef, portraits: string[]) {
    if (ref.scope === 'srd') return window.api.setSrdPortraits(ref, portraits);
    const c = await window.api.getCard(ref);
    if (c) await window.api.saveCard(ref.scope, { ...c, portraits });
  }

  // Добавить портрет из хранилища (vaultPath), из буфера обмена или с диска. Для встроенных карточек картинка
  // копируется в библиотеку.
  async addPortrait(ref: CardRef, vaultPath?: string, fromClipboard = false) {
    const summary = this.all.find((c) => sameRef(c.ref, ref));
    const res = await window.api.addCardImage(imageScope(ref.scope), vaultPath, placeOf(summary)?.folder, fromClipboard);
    const c = res && (await window.api.getCard(ref));
    if (c && !c.portraits.includes(res.path)) await this.writePortraits(ref, [...c.portraits, res.path]);
  }

  // Убрать портрет. Файл удаляется, только если его копировало приложение и он больше никому не нужен.
  async removePortrait(ref: CardRef, p: string) {
    const c = await window.api.getCard(ref);
    if (!c) return;
    await this.writePortraits(ref, c.portraits.filter((x) => x !== p));
    await window.api.discardCardImages(imageScope(ref.scope), [p], true);
  }

  async makeMainPortrait(ref: CardRef, p: string) {
    const c = await window.api.getCard(ref);
    if (c) await this.writePortraits(ref, [p, ...c.portraits.filter((x) => x !== p)]);
  }

  // Новое название своей карточки (с плитки — без редактора). Файл карточки не переименовывается.
  async rename(ref: CardRef, name: string) {
    const c = ref.scope === 'srd' ? null : await window.api.getCard(ref);
    if (c && name.trim()) await window.api.saveCard(ref.scope, { ...c, name: name.trim() });
  }

  // Удаление спрашивает ядро: заодно предлагает удалить картинки, которые есть только у этой карточки.
  async remove(ref: CardRef) {
    if (!(await window.api.deleteCard(ref))) return false;
    if (sameRef(ref, this.selected)) this.select(null);
    if (sameRef(ref, this.peeked)) this.peeked = null;
    return true;
  }

  // Импорт файлов карточек в выбранное место. Возвращает сообщение для пользователя или null.
  // place — куда класть (иначе спросим), например папка партии текущего приключения.
  async importFiles(place?: Place | null): Promise<string | null> {
    const files = await window.api.pickImportFiles();
    if (!files.length) return null;
    place ??= await this.choosePlace({ title: t('best.whereImport'), action: t('best.import'), library: true });
    if (!place) return null;
    return this.importInto(files, place);
  }

  // A character's JSON from the clipboard (Pathbuilder's «Export JSON», an LSS export) — into the place (else asked).
  async importClipboard(place?: Place | null): Promise<string | null> {
    let file: string;
    try {
      file = await window.api.clipboardExport(currentSystem(store.state.adventures));
    } catch (e) {
      return ipcError(e);
    }
    place ??= await this.choosePlace({ title: t('best.whereImport'), action: t('best.import'), library: true });
    if (!place) return null;
    return this.importInto([file], place);
  }

  // The party folder of the current adventure (or of the whole vault): characters from an account go there.
  partyPlace(): Place {
    const app = store.state;
    const here = app.vault.tree ? roleFolderHere(app.vault.tree, app.adventures, 'party') : null;
    const name = roleNames().party[0]!;
    return { scope: 'vault', folder: here?.path ?? (app.adventures.current ? `${app.adventures.current}/${name}` : name) };
  }

  // Characters of the GM's account (ids from the list or links to their pages) — into the place, like files.
  async importFromAccount(importer: string, links: string[], place: Place, fresh = false): Promise<string> {
    const files: string[] = [];
    const errors: string[] = [];
    for (const link of links) {
      try {
        files.push((await window.api.accountExport(importer, link, fresh)).file);
      } catch (e) {
        errors.push(ipcError(e));
      }
    }
    const text = files.length ? await this.importInto(files, place) : '';
    return [text, ...errors].filter(Boolean).join('\n');
  }

  // Files into a place: new cards; characters that have a card there already — «What changed», update or a new one.
  private async importInto(files: string[], place: Place): Promise<string> {
    const { count, errors, matches } = await window.api.importCards(files, place.scope, place.folder, false, currentSystem(store.state.adventures));
    // Персонажи из экспортов, у которых карточка уже есть: показать изменения и спросить — обновить или создать новую.
    const updated: string[] = [];
    let added = count;
    for (const m of matches) {
      const current = await window.api.getCard(m.ref);
      const next = await window.api.readExport(m.file, m.importer);
      const choice: ImportChoice = current ? await this.askImport({ target: m.ref, current, next, import: true }) : { kind: 'new' };
      if (choice.kind === 'update') {
        try {
          if (await window.api.updateFromExport(m.ref, m.file, m.importer, choice.merged)) updated.push(choice.merged?.name ?? next.name);
          else errors.push(t('best.readFailed', { error: next.name }));
        } catch (e) { errors.push(ipcError(e)); }
      } else if (choice.kind === 'new') {
        const r = await window.api.importCards([m.file], place.scope, place.folder, true);
        added += r.count;
        errors.push(...r.errors);
      }
    }
    return [
      added || !updated.length ? t('best.imported', { count: added }) : '',
      updated.length ? t('best.updated', { list: updated.join(', ') }) : '',
      ...errors,
    ]
      .filter(Boolean)
      .join('\n');
  }

  // Экспорт всех карточек библиотеки или папки бестиария.
  async exportPlace(vaultName: string, title: (folder: string) => string): Promise<string | null> {
    const place = await this.choosePlace({ title: t('best.whichExport'), action: t('best.export'), library: true });
    if (!place) return null;
    const name = place.scope === 'library' ? t('best.libraryFile') : t('best.cardsOf', { name: title(place.folder) || vaultName });
    const n = await window.api.exportCards({ scope: place.scope, folder: place.folder, name });
    return n === null ? null : t('best.exported', { count: n });
  }
}

export const bestiary = new Bestiary();

// The text of an error from the core, without Electron's «Error invoking remote method …».
export const ipcError = (e: unknown) => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e));

async function refresh() {
  bestiary.all = await window.api.listCards();
  bestiary.rev++;
  bestiary.checkExternal();
}

// Список грузится при первом показе бестиария, а не при запуске: этот файл попадает и в окно игроков.
let loaded: Promise<void> | null = null;
export function connectCards(): Promise<void> {
  if (!loaded) {
    window.api.onCardsChanged(refresh);
    loaded = refresh();
  }
  return loaded;
}

$effect.root(() => {
  // Запоминаем фильтры.
  $effect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(bestiary.filters));
    } catch {
      /* не страшно */
    }
  });
});
