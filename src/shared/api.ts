// API, который preload открывает окнам как window.api.
import type { MapDraft } from '../modules/tools/mapeditor/edit';
import type { AssetPackManifest, InstalledAssetPack, MapAsset } from './mapassets';
import type { GeneratorFile } from './generators';
import type { BlockedEntry, Need, RepoCatalog, RepoEntry, RepoInfo, RepoProgress, ReportedEntry, ReportReason } from './repo';
import type { BuiltinSounds } from './sounds';
import type { ContentManifest } from './content';
import type { Card, CardRef, CardScope, CardSummary, ImportMatch, ImportPreview } from './cards';
import type { AccountCharacter, AccountStatus } from '../systems/importer';
import type { BuiltinBook } from './compendium';
import type { Note } from './notes';
import type { Sketch } from './sketch';
import type { TrashItem, TrashKind, TrashPlace, TrashSettings } from './trash';
import type { ActionArgs, ActionName, AppState, ModuleId } from './types';
import type { UpdateInfo, UpdateSettings } from './updates';
import type { TgChat, TgMessage, TgStatus, TgTable } from './telegram';
import type { Game, ScheduleData } from './schedule';
import type { PlayerRoll, PlayerStatus } from './players';
import type { InventoryAction } from './inventory';
import type { AdvancementResult, AdvancementReview } from './advancement';

// The control window's title bar (main/windows.ts): the system one, or the tab bar as the title bar — with the
// traffic lights inside (macOS) or the system buttons over the corner (Windows, Linux).
export type WindowFrame = 'system' | 'mac' | 'overlay';
// The setting: on — the tab bar is the title bar; byDefault — what "no setting" means on this system.
export interface TitleBarSetting {
  on: boolean;
  byDefault: boolean;
  // What the window was made with.
  now: WindowFrame;
}

export type AdditionalDisplayContent = 'maps' | 'handouts';

export interface DisplayTargets {
  main: number;
  additional: number | null;
  // Retained when the additional display disconnects, until the GM restores the layer or reassigns it.
  content: AdditionalDisplayContent | null;
}

export interface DisplayInfo {
  id: number;
  primary: boolean;
  label: string;
  width: number;
  height: number;
}

export interface BackupInfo {
  id: string;
  created: number;
  reason: 'open' | 'auto' | 'quit' | 'manual' | 'before-restore';
  vault: string | null;
  vaultName: string;
  files: number;
  bytes: number;
}

export interface Api {
  systemUpdate(action: import('./updates').SystemUpdateAction): Promise<import('./updates').SystemUpdateStatus | null>;
  activeSystems(): Promise<string[]>;
  getState(): Promise<AppState>;
  dispatch<K extends ModuleId, A extends ActionName<K>>(module: K, name: A, ...payload: ActionArgs<K, A>): Promise<AppState>;
  onState(cb: (state: AppState) => void): void;

  // Карточки живут отдельно от состояния: их сотни, рассылать их после каждого действия незачем.
  // Встроенные звуки (resources/sounds): пути «sound:…».
  builtinSounds(): Promise<BuiltinSounds>;

  // The players' sheets in a browser on the local network (shared/players.ts).
  restParty(): Promise<import('./rest').RestCandidate[]>;
  restSheets(targets: import('./rest').RestTarget[]): Promise<boolean>;
  playerStatus(): Promise<PlayerStatus>;
  setPlayersOn(on: boolean): Promise<PlayerStatus>;
  allowPhoneLss(token: string, allow: boolean): Promise<PlayerStatus>;
  renewPlayer(ref: CardRef): Promise<PlayerStatus>;
  reviewAdvancement(ref: CardRef, id: string, review: AdvancementReview, comment?: string): Promise<AdvancementResult>;
  onPlayerStatus(cb: (status: PlayerStatus) => void): void;
  onPlayerRoll(cb: (who: string, roll: PlayerRoll) => void): void;

  listCards(): Promise<CardSummary[]>;
  getCard(ref: CardRef): Promise<Card | null>;
  onCardsChanged(cb: () => void): void;
  // Сохранить карточку. Существующая (id есть в этом месте) пишется в свой файл, новая — в библиотеку
  // или в папку бестиария хранилища folder (путь внутри хранилища). Возвращает ссылку на сохранённую.
  // scope 'srd' — правка встроенной карточки (ложится в библиотеку и заменяет встроенную под той же ссылкой).
  saveCard(scope: CardScope, card: Card, folder?: string): Promise<CardRef>;
  updateSheetStats(ref: CardRef, before: unknown, stats: unknown): Promise<boolean>;
  updateInventory(ref: CardRef, action: InventoryAction): Promise<boolean>;
  inventorySuggestions(system: string, query: string): Promise<string[]>;
  // Удалить карточку: спрашивает подтверждение и про её картинки. true — удалили.
  deleteCard(ref: CardRef): Promise<boolean>;
  // Убрать правку встроенной карточки — снова как в SRD (спросит подтверждение). true — убрали.
  revertSrdCard(ref: CardRef): Promise<boolean>;
  // Портреты встроенной карточки (хранятся в библиотеке, общие для всех её переводов).
  setSrdPortraits(ref: CardRef, portraits: string[]): Promise<void>;
  // Убрать картинки, скопированные для несохранённого черновика (если ими никто не пользуется).
  // ownedOnly — не трогать картинки из папок персонажей (там обычно файлы пользователя).
  discardCardImages(scope: CardScope, paths: string[], ownedOnly?: boolean): Promise<void>;
  // Черновик копии для другого места (картинки копируются туда же). Сохраняется через saveCard.
  // copied — картинки, скопированные для черновика (убрать через discardCardImages, если не сохранят).
  copyCardDraft(ref: CardRef, to: CardScope, folder?: string): Promise<{ card: Card; copied: string[] } | null>;
  moveCard(ref: CardRef, to: CardScope, folder?: string): Promise<CardRef | null>;
  // Добавить картинку: из хранилища (vaultPath) или с диска через диалог. Путь для card.portraits и был ли
  // файл скопирован; null — отменили.
  addCardImage(scope: CardScope, vaultPath?: string, folder?: string, fromClipboard?: boolean): Promise<{ path: string; copied: boolean } | null>;
  // Экспорт выбранных карточек или всего места хранения в файл (диалог). Число карточек или null — отменили.
  exportCards(what: { refs?: CardRef[]; scope?: CardScope; folder?: string; name: string }): Promise<number | null>;
  // Импорт: выбрать файлы (диалог), затем импортировать их в выбранное место.
  pickImportFiles(): Promise<string[]>;
  // matches — персонажи из экспортов других сервисов, у которых в этом месте уже есть карточка: окно спрашивает,
  // обновить её или создать новую (asNew — импортировать их новыми).
  // system — the adventure's: a character export of another system's importer is not taken (an error).
  importCards(files: string[], scope: CardScope, folder?: string, asNew?: boolean, system?: string): Promise<{ count: number; errors: string[]; matches: ImportMatch[] }>;
  // Выбрать экспорт персонажа для импортёра (диалог) и прочитать его для предпросмотра. null — отменили.
  pickExport(importer: string): Promise<{ file: string; preview: ImportPreview } | null>;
  // Прочитать экспорт по пути (для совпадений импорта).
  readExport(file: string, importer: string): Promise<ImportPreview>;
  // Данные импортёра (LSS: таблица заклинаний): сколько загружено, вся таблица, очистить; событие — таблица
  // изменилась (id импортёра).
  lssSheetCommand(card: string, member: string, command: import('./lssRoom').CombatCommand, expected?: string): Promise<import('./lssRoom').HealthResult>;
  lssHealth(id: string, member: string, command: import('./lssRoom').CombatCommand): Promise<import('./lssRoom').HealthResult>;
  lssCard(request: import('./lssRoom').RoomCardAction): Promise<CardRef | null>;
  lssSheetMemory(): Promise<number>;
  lssSheetWindow(member: string, action: import('./lssRoom').SheetWindowAction): Promise<boolean>;
  lssLabReturn?(): Promise<boolean>;
  lssRoom(action?: import('./lssRoom').RoomAction): Promise<import('./lssRoom').RoomView>;
  onLssRoom(cb: (room: import('./lssRoom').RoomView) => void): () => void;
  importerTableSize(importer: string): Promise<number>;
  importerTable(importer: string): Promise<Record<string, unknown>>;
  onImporterTableChanged(cb: (importer: string) => void): void;
  clearImporterTable(importer: string): Promise<void>;
  // The GM's account in the importer's service (null — the importer has none): who is signed in; sign in on the
  // service's page (resolves when its window is closed); sign out; the whole table from the account.
  importerAccount(importer: string, localOnly?: boolean): Promise<AccountStatus | null>;
  signInImporter(importer: string): Promise<AccountStatus | null>;
  signOutImporter(importer: string): Promise<void>;
  fetchImporterTable(importer: string): Promise<{ before: number; total: number; errors: string[] } | null>;
  // Characters of the account: the GM's list; one character (an id or a link to its page) as an export file and its
  // preview — it then goes the way of a file (importCards, updateFromExport). fresh — not from the list just read.
  accountCharacters(importer: string): Promise<{ rows: AccountCharacter[]; error?: string }>;
  accountExport(importer: string, link: string, fresh?: boolean): Promise<{ file: string; preview: ImportPreview }>;
  // A character's JSON from the clipboard (any importer's) as an export file; not one — an error.
  clipboardExport(system?: string): Promise<string>;
  // Обновить карточку персонажа из экспорта (прежняя версия — в корзину); merged — итог, собранный из выбранных
  // мастером изменений (нет — всё из файла).
  updateFromExport(ref: CardRef, file: string, importer: string, merged?: { name: string; system: string; stats: unknown }): Promise<CardRef | null>;
  library(): Promise<{ path: string | null; isDefault: boolean }>;
  chooseLibrary(reset?: boolean): Promise<void>;
  revealLibrary(): Promise<void>;
  // The name generator's own lists in <library>/names/<lang>/: all of them, load files (a dialog; null — cancelled),
  // open the folder.
  listNameLists(): Promise<{ file: string; lang: string; text: string }[]>;
  importNameLists(): Promise<{ count: number; errors: string[] } | null>;
  revealNameLists(): Promise<void>;
  // Save text into a file the GM picks (name — the suggested name with an extension). false — cancelled or failed.
  saveTextFile(name: string, text: string): Promise<boolean>;
  // A picture (vault path or «library:…») into the clipboard as PNG; false — it could not be read.
  copyImage(path: string): Promise<boolean>;

  // Хранилище перечитано (файлы изменились — в приложении или снаружи).
  onVaultRescan(cb: () => void): void;
  // Записки (shared/notes.ts): пути — внутри хранилища, только «….note.json».
  readNote(path: string): Promise<Note | null>;
  writeNote(path: string, note: Note): Promise<boolean>;
  // Новая записка в папке (создаётся, если её нет). Путь к файлу или null.
  createNote(folder: string, title: string, note: Note): Promise<string | null>;
  // Новое название = новое имя файла. Новый путь или null.
  renameNote(path: string, title: string): Promise<string | null>;
  // Canvases (shared/sketch.ts): the same, only «….sketch.json».
  readSketch(path: string): Promise<Sketch | null>;
  writeSketch(path: string, sketch: Sketch): Promise<boolean>;
  createSketch(folder: string, title: string, sketch: Sketch): Promise<string | null>;
  // A generated picture into a maps folder, under a free name; its path.
  // `cover` — the picture of a map's roofs: «title.cover.png».
  addMapImage(folder: string, title: string, data: Uint8Array, cover?: boolean): Promise<string | null>;
  renameSketch(path: string, title: string): Promise<string | null>;
  setActivePuzzle(data: import('./riddles').ActivePuzzle | null): Promise<void>;
  // The map editor's drafts (main/mapdrafts.ts).
  listMapDrafts(): Promise<string[]>;
  readMapDraft(path: string): Promise<MapDraft | null>;
  writeMapDraft(path: string, draft: MapDraft): Promise<boolean>;
  createMapDraft(folder: string, title: string, draft: MapDraft): Promise<string | null>;
  renameMapDraft(path: string, title: string): Promise<string | null>;
  deleteMapDraft(path: string): Promise<boolean>;
  // The GM's own pictures for the map editor: the index of <library>/assets/ (main/mapassets.ts).
  listMapAssets(fresh?: boolean): Promise<{ list: MapAsset[]; cut: boolean; packs: InstalledAssetPack[] }>;
  revealMapAssets(): Promise<void>;
  // Packs of assets (main/assetpacks.ts): a folder of assets/ saved as a «.sgassets» file (null — not saved), such a
  // file installed (null — none chosen), a pack's folder to the trash. Errors — «assetpack:<code>».
  exportAssetPack(folder: string, meta: { title: string; author?: string; license?: string }): Promise<AssetPackManifest | null>;
  installAssetPack(): Promise<(InstalledAssetPack & { replaced: boolean }) | null>;
  removeAssetPack(folder: string): Promise<boolean>;
  // …and in the Community: a folder published as its pack; a pack downloaded and installed.
  repoPublishAssets(p: { source: string; folder: string; title: string; description: string; lang: string; author?: string; license?: string; cover?: string }): Promise<RepoEntry | null>;
  repoInstallAssets(source: string, entry: RepoEntry): Promise<(InstalledAssetPack & { replaced: boolean }) | null>;
  onMapAssetsChanged(cb: () => void): void;

  // Справочник (shared/compendium.ts): Markdown-записи в папках справочника хранилища и в библиотеке
  // («library:compendium/…»). Удаление записи библиотеки — trashLibraryEntry.
  readEntry(path: string): Promise<string | null>;
  listLibraryEntries(): Promise<{ path: string; text: string }[]>;
  // Встроенный справочник (SRD по редакциям), только чтение.
  listBuiltinEntries(): Promise<BuiltinBook[]>;
  listGenerators(): Promise<GeneratorFile[]>;
  writeEntry(path: string, text: string): Promise<boolean>;
  createEntry(folder: string, title: string, text: string): Promise<string | null>;
  renameEntry(path: string, title: string): Promise<string | null>;
  onCompendiumChanged(cb: () => void): void;
  // Переименовать файл хранилища (картинку, трек): name — без расширения. Ссылки в состоянии и в портретах карточек
  // поправит ядро. Новый путь или null.
  importMapClip(clip: import('./youtubeMap').MapClip): Promise<import('./youtubeMap').ClipResult>;
  cancelMapClip(): Promise<void>;
  renameFile(path: string, name: string): Promise<string | null>;
  // Журнал (shared/journal.ts): Markdown-заметки в папках журнала хранилища. Удаление — действие vault/trash.
  readPage(path: string): Promise<string | null>;
  writePage(path: string, text: string): Promise<boolean>;
  createPage(folder: string, title: string, text: string): Promise<string | null>;
  createPageFolder(folder: string, title: string): Promise<string | null>;
  // Новое название = новое имя файла; перенос — в другую папку журнала. Новый путь или null.
  renamePage(path: string, title: string): Promise<string | null>;
  movePage(path: string, folder: string): Promise<string | null>;
  // Rename a folder inside a journal folder; the new path or null.
  renamePageFolder(path: string, title: string): Promise<string | null>;
  // A library entry of the compendium — to the trash (asks to confirm). true — removed.
  trashLibraryEntry(path: string): Promise<boolean>;
  // Updates (shared/updates.ts): the setting, a check now, open a release page, a newer version found on launch.
  pathForFile(file: File): string;
  // The control window's title bar: chosen when the window is made (--sg-frame); the setting makes it anew.
  frame: WindowFrame;
  controlReady(): void;
  onFullscreen(cb: (on: boolean) => void): void;
  titleBar(): Promise<TitleBarSetting>;
  setTitleBar(on: boolean): Promise<TitleBarSetting>;
  setTitleBarColors(colors: { color: string; symbolColor: string }): void;
  updateSettings(): Promise<UpdateSettings>;
  setUpdateSettings(next: Partial<UpdateSettings>): Promise<UpdateSettings>;
  checkForUpdates(): Promise<UpdateInfo>;
  appVersion(): Promise<string>;
  openRelease(url: string): Promise<void>;
  onUpdateAvailable(cb: (info: UpdateInfo) => void): void;
  downloadUpdate(): Promise<void>;
  installUpdate(): Promise<void>;
  onUpdateProgress(cb: (pct: number) => void): void;
  onUpdateReady(cb: () => void): void;
  onUpdateError(cb: () => void): void;
  // Telegram (main/telegram.ts): status and chats, token, a chat on/off and its label; sending — text (Telegram HTML),
  // a picture of the vault or library, a capture of a part of this window (in CSS pixels). Result: sent, errors.
  telegramStatus(): Promise<TgStatus>;
  setTelegramToken(token: string | null): Promise<TgStatus>;
  updateTelegramChat(id: number, patch: Partial<Pick<TgChat, 'enabled' | 'label' | 'table'>>): Promise<TgStatus>;
  // Tables (the groups of people who play together): the whole list; chats of a removed table lose it.
  setTelegramTables(tables: TgTable[]): Promise<TgStatus>;
  // About: open one of its links (shared/about.ts); the menu asks to open a settings section.
  openLink(url: string): Promise<void>;
  openEntrySource(url: string): Promise<void>;
  onOpenSettings(cb: (section: string) => void): void;
  // The game schedule (shared/schedule.ts, common to all vaults): the whole of it; the games as edited; announce a
  // game (its occurrence key) to its table with «I'll come» buttons; changes (answers, reminders sent).
  schedule(): Promise<ScheduleData>;
  saveSchedule(games: Game[]): Promise<ScheduleData>;
  announceGame(key: string): Promise<{ sent: number; error?: string }>;
  // The game changed after its announcement: edit the sent announcement; notify — and tell the players what changed.
  updateAnnouncement(key: string, notify: boolean): Promise<{ error?: string }>;
  onScheduleChanged(cb: () => void): void;
  forgetTelegramChat(id: number): Promise<TgStatus>;
  telegramSendText(chats: number[], html: string, replyTo?: number): Promise<{ sent: number; errors: string[] }>;
  // The inbox: what players wrote in enabled chats and what the app sent; mark read / clear (a chat or all); a
  // photo as a data: URL; a new message as it comes.
  telegramInbox(): Promise<TgMessage[]>;
  telegramMarkRead(chat?: number): Promise<TgMessage[]>;
  telegramClearInbox(chat?: number): Promise<TgMessage[]>;
  telegramPhoto(name: string): Promise<string | null>;
  // Delete a message the app sent — for everyone (Telegram allows 48 hours); an error text or null. Hide any message
  // in the app only. Send an image's bytes (pasted or dropped) as a picture.
  telegramDelete(id: string): Promise<string | null>;
  telegramHide(id: string): Promise<TgMessage[]>;
  telegramSendBytes(chats: number[], data: Uint8Array, name: string, caption?: string): Promise<{ sent: number; errors: string[] }>;
  onTelegramMessage(cb: (m: TgMessage) => void): void;
  telegramSendFile(chats: number[], path: string, caption?: string): Promise<{ sent: number; errors: string[] }>;
  telegramSendCapture(chats: number[], rect: { x: number; y: number; width: number; height: number }, name: string, caption?: string): Promise<{ sent: number; errors: string[] }>;
  onTelegramChanged(cb: () => void): void;
  // Полная резервная копия одним файлом (.sgbackup, main/archive.ts): сколько весят библиотека и папка хранилища,
  // сохранить (media — вместе с картинками и музыкой хранилища; путь или null), восстановить (спросит файл и куда).
  backupSizes(): Promise<{ library: number; media: number }>;
  saveFullBackup(media: boolean): Promise<string | null>;
  restoreFullBackup(): Promise<{ files: number; vault: string } | null>;
  // Приключение одним файлом (.sgpack, main/packs.ts): экспорт спросит про музыку и куда сохранить (путь или null),
  // импорт — какой файл (что вышло или null — отменили).
  exportAdventure(name: string): Promise<string | null>;
  // Удалить приключение: папка — в корзину, его сцены, заготовки и разметка карт — из приложения (спросит).
  deleteAdventure(name: string): Promise<boolean>;
  // The new name, or null (taken, not an adventure).
  renameAdventure(from: string, name: string): Promise<string | null>;
  // The cover from a picture outside the vault (abs) or in it (rel).
  setAdventureCover(adventure: string, from: { abs?: string; rel?: string }): Promise<boolean>;
  // Импорт в два шага: выбрать файл (название из него, есть ли такое уже, свободный вариант), потом — импорт под
  // выбранным названием (занятое не принимается).
  pickAdventurePack(): Promise<{ file: string; name: string; exists: boolean; suggestion: string } | null>;
  adventureNameFree(name: string): Promise<boolean>;
  importAdventure(file: string, name: string): Promise<{ name: string; renamed: boolean; scenes: number; encounters: number; cards: number; needs: (Need & { source: string | null })[] } | null>;
  // The adventure repository (main/repo.ts, shared/repo.ts). Errors come as `repo:<code>` in the message.
  repoInfo(): Promise<RepoInfo>;
  setRepoName(name: string): Promise<RepoInfo>;
  // Sources of adventures: a repository is checked before it is added; the official one can only be turned off.
  repoAddSource(name: string, url: string): Promise<RepoInfo>;
  repoRemoveSource(id: string): Promise<RepoInfo>;
  repoSetSourceOff(id: string, off: boolean): Promise<RepoInfo>;
  repoCatalog(source: string): Promise<RepoCatalog>;
  // A complaint about an entry (anyone may send one).
  repoReport(source: string, author: string, id: string, reason: ReportReason, text: string): Promise<void>;
  // The admin of a repository: the token (checked before it is kept; '' — forget), complaints, taking down.
  repoSetAdmin(source: string, token: string): Promise<RepoInfo>;
  repoAdminReports(source: string): Promise<ReportedEntry[]>;
  repoAdminRemove(source: string, author: string, id: string, block: boolean): Promise<void>;
  repoAdminDismiss(source: string, author: string, id: string): Promise<void>;
  // Blocked entries and lifting a block (the author may publish it again).
  repoAdminBlocked(source: string): Promise<BlockedEntry[]>;
  repoAdminUnblock(source: string, author: string, id: string): Promise<void>;
  // A cover as a data: URL (null — none or not reachable).
  repoCover(source: string, author: string, id: string, version: number): Promise<string | null>;
  // A cover from a file of the disk or the clipboard: its name for the publish («outside:…») and a picture to show.
  repoCoverFile(): Promise<{ cover: string; preview: string } | null>;
  repoCoverPaste(): Promise<{ cover: string; preview: string } | null>;
  // What an adventure weighs: all of it, its music, its PDFs (bytes).
  repoSizes(adventure: string): Promise<{ total: number; music: number; pdf: number; images: number; files: number } | null>;
  // Publish or update (the same entry if this vault published it before); cover — a picture of the vault.
  // id — the entry to update when the vault has no mark of it (null — a new one).
  repoPublish(p: { source: string; adventure: string; title: string; description: string; lang: string; music: boolean; pdf: boolean; cover?: string; id?: string | null }): Promise<RepoEntry | null>;
  repoUnpublish(source: string, id: string): Promise<void>;
  // System packs in the Community: publish one of the GM's own, download one into the library (its id).
  // cover — a picture of the vault (none — the entry keeps the one it has).
  repoPublishSystem(p: { source: string; pack: string; title: string; description: string; lang: string; cover?: string }): Promise<RepoEntry | null>;
  repoInstallSystem(source: string, entry: RepoEntry): Promise<string | null>;
  // Bestiaries: publish the chosen cards (id — update that entry), download into the library (a newer version
  // replaces the cards of the old one; the number of cards), remove a downloaded one (key «source/author/id»).
  repoPublishBestiary(p: { source: string; refs: CardRef[]; title: string; description: string; lang: string; cover?: string; id?: string }): Promise<RepoEntry | null>;
  repoInstallBestiary(source: string, entry: RepoEntry): Promise<number>;
  repoRemoveBestiary(key: string): Promise<boolean>;
  // Content of a system (shared/content.ts): download from the Community, publish an .sgcontent file (its author),
  // install from a file (dialog; null — cancelled), remove.
  repoInstallContent(source: string, entry: RepoEntry): Promise<ContentManifest>;
  repoPublishTheme(p: import('./repo').PublishTheme): Promise<RepoEntry>;
  repoPublishContent(p: { source: string; file: string; title: string; description: string; lang: string; cover?: string }): Promise<RepoEntry>;
  pickThemeFile(): Promise<import('./sheetTheme').InstalledTheme | null>;
  installContentFile(): Promise<ContentManifest | null>;
  removeContent(id: string): Promise<boolean>;
  // Download into a temporary file, then install under a name (like the import of a file) or discard it.
  repoDownload(source: string, author: string, id: string): Promise<{ file: string; name: string; exists: boolean; suggestion: string } | null>;
  repoInstall(file: string, name: string, entry: RepoEntry, source: string): Promise<{ name: string; renamed: boolean; scenes: number; encounters: number; cards: number } | null>;
  repoDiscard(file: string): Promise<void>;
  // System packs of the GM's own (in the library): save from the builder (`was` — the id before an edit), delete
  // (to the trash), import a file (asks before replacing), export one. Errors come as `syspack:<what>`.
  saveSystem(pack: unknown, was?: string): Promise<string>;
  deleteSystem(id: string): Promise<boolean>;
  importSystem(): Promise<string | null>;
  exportSystem(id: string): Promise<boolean>;
  // The author key to a file and back (asks where; true / the new info — done).
  repoExportKey(): Promise<boolean>;
  repoImportKey(): Promise<RepoInfo | null>;
  // The GM says the author's key is kept already (no reminder to save it).
  repoKeyKept(): Promise<RepoInfo>;
  // The author key as its 24 recovery words (only when there is a key) and back (asks before replacing another
  // author's key; null — the GM said no).
  repoRecoveryWords(): Promise<string[]>;
  repoLoadKeyWords(words: string[]): Promise<RepoInfo | null>;
  onRepoProgress(cb: (p: RepoProgress) => void): void;
  // Снимки данных приложения (main/backups.ts): список (новые сверху), сделать сейчас, восстановить (спросит
  // подтверждение; число записанных файлов, 0 — отменили), открыть папку снимков.
  listBackups(): Promise<BackupInfo[]>;
  createBackup(): Promise<BackupInfo | null>;
  restoreBackup(id: string, parts: { vault: boolean; library: boolean }): Promise<number>;
  revealBackups(): Promise<void>;
  // Папка снимков и полных копий; выбрать другую (reset — по умолчанию) — снимки переезжают туда.
  backupsDir(): Promise<{ path: string; isDefault: boolean }>;
  chooseBackupsDir(reset?: boolean): Promise<{ path: string; isDefault: boolean }>;
  // Данные инструментов в библиотеке (общие для всех кампаний): pointbuy.json — свои расы.
  readLibraryData(name: string): Promise<unknown>;
  writeLibraryData(name: string, data: unknown): Promise<boolean>;
  // Открыть файл хранилища в программе по умолчанию.
  openFile(path: string): Promise<void>;
  // Корзина приложения (main/trash.ts): у хранилища и библиотеки своя. Вернуть (что вернулось или null), удалить
  // насовсем и очистить (спросят подтверждение), показать папку .trash в Finder.
  listTrash(): Promise<{ vault: TrashItem[]; library: TrashItem[] }>;
  restoreTrash(place: TrashPlace, id: string): Promise<{ title: string; path: string; kind: TrashKind } | null>;
  purgeTrash(place: TrashPlace, id: string, title: string): Promise<boolean>;
  emptyTrash(): Promise<boolean>;
  revealTrash(place: TrashPlace): Promise<void>;
  // Настройки корзины: удалять сразу или в корзину, через сколько дней очищать (0 — никогда).
  trashSettings(): Promise<TrashSettings>;
  setTrashSettings(next: Partial<TrashSettings>): Promise<TrashSettings>;
  onTrashChanged(cb: () => void): void;

  listDisplays(): Promise<DisplayInfo[]>;
  onDisplaysChanged(cb: () => void): void;

  openDisplay(id: number, additional?: number, content?: AdditionalDisplayContent): Promise<void>;
  closeDisplay(): Promise<void>;
  getDisplayStatus(): Promise<DisplayTargets | null>;
  onDisplayStatus(cb: (targets: DisplayTargets | null) => void): void;
}

declare global {
  interface Window {
    api: Api;
  }
}
