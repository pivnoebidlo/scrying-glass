import type { InstalledTheme } from './sheetTheme';
import type { Lang, LangSetting } from './i18n/core';
import { builtinSoundTitle } from './sounds';
import type { SystemPack } from './syspack';
import type { ContentManifest } from './content';
// Хранилище: папка на диске, внутри которой лежит всё (приключения, главы, персонажи, карты, музыка).
// Здесь только типы и чистые функции: модуль используется и ядром, и окнами.

export const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
export const VIDEO_EXT = ['.mp4', '.webm'];
export const isVideo = (path: string) => VIDEO_EXT.includes(extOf(path));
export const AUDIO_EXT = ['.mp3', '.ogg', '.wav', '.flac', '.m4a'];
// Files accepted when dropping or pasting into a role folder.
export const extOf = (name: string) => name.slice(name.lastIndexOf('.')).toLowerCase();
export const roleAccepts = (role: FolderRole, name: string) =>
  ((role === 'maps' || role === 'backgrounds') && isVideo(name)) ||
  (role === 'music' ? AUDIO_EXT : role === 'journal' ? ['.pdf'] : IMAGE_EXT).includes(extOf(name));

// note — записка, сделанная в приложении («….note.json», см. shared/notes.ts); sketch — a canvas («….sketch.json», shared/sketch.ts); entry — запись справочника (.md в папках справочника,
// см. shared/compendium.ts); page — заметка журнала (.md в папках журнала, см. shared/journal.ts).
export type FileKind = 'image' | 'video' | 'audio' | 'note' | 'sketch' | 'entry' | 'page' | 'pdf';
// PDF files: only in journal folders (the GM's books and adventures, read during the game).
export const PDF = /\.pdf$/i;

// Пути внутри хранилища — относительные, через «/», корень — пустая строка.
export interface VaultFile {
  path: string;
  name: string;
  kind: FileKind;
}

export interface VaultFolder {
  path: string;
  name: string;
  folders: VaultFolder[];
  files: VaultFile[];
}

export interface VaultState {
  demoLanguage?: 'ru' | 'en';
  root: string | null;
  name: string;
  tree: VaultFolder | null;
  // Недавно открытые хранилища, самое свежее первым.
  recent: string[];
  // Названия папок ролей (настройки приложения, с учётом названий по умолчанию).
  roles: RoleNames;
  // Отключённые в настройках ролевые системы (id).
  systemsOff: string[];
  // Parts of the interface the GM hid (shared/parts.ts); their data stays.
  partsOff: string[];
  // Systems described by packs (built-in and the GM's own, shared/syspack.ts): the windows register them.
  systems: SystemPack[];
  sheetThemes?: InstalledTheme[];
  // Content of systems installed to the library (shared/content.ts): what built-in creatures and books there are.
  content: ContentManifest[];
  // Interface language: the setting ('auto' or a language) and what it resolved to.
  language: LangSetting;
  lang: Lang;
  // The control window's colour theme (app settings); the player screen keeps its own look.
  theme: ThemeSetting;
  // The GM's own hotkeys (app settings; id → combo, only the changed ones — shared/hotkeys.ts).
  hotkeys: Record<string, string>;
  // Hidden themes the GM has found (they stay in the list of themes).
  themesFound: string[];
  // The theme before the hidden one (its «Exit» goes back to it).
  themeBefore: ThemeSetting;
  // The very first launch: the GM picks the systems they play before anything else (Welcome).
  chooseSystems?: boolean;
}

// Colour themes of the control window (renderer/lib/theme.css): 'auto' follows the system (dark or light); parchment
// suits fantasy, space and neon (cyberpunk) — science fiction.
// 'oldschool' — hidden (an easter egg: typed in Settings → About), in the list only once found.
export const THEMES = ['auto', 'dark', 'light', 'parchment', 'space', 'neon', 'gothic', 'western', 'wasteland', 'oldschool'] as const;
export const HIDDEN_THEMES: readonly string[] = ['oldschool'];
export type ThemeSetting = (typeof THEMES)[number];
export const isTheme = (v: unknown): v is ThemeSetting => THEMES.includes(v as ThemeSetting);
// Light themes: native parts (scrollbars, menus, dialogs) go light with them.
export const isLightTheme = (v: string) => v === 'light' || v === 'parchment' || v === 'western';
// The window background while the page loads, per theme (as --bg-primary).
export const THEME_BACKGROUND: Record<Exclude<ThemeSetting, 'auto'>, string> = { dark: '#1e1e1e', light: '#ffffff', parchment: '#f3e9d2', space: '#0c1220', neon: '#0a0a12', gothic: '#110a0c', western: '#efe0c4', wasteland: '#15140f', oldschool: '#0000aa' };

// Назначение папки угадывается по названию. Это подсказка, а не требование.
export type FolderRole = 'characters' | 'party' | 'maps' | 'music' | 'backgrounds' | 'handouts' | 'bestiary' | 'compendium' | 'journal';
export type RoleNames = Record<FolderRole, string[]>;

// Названия по умолчанию. Первое — то, с которым приложение создаёт папку (стандартные папки приключения).
export const DEFAULT_ROLES: RoleNames = {
  characters: ['characters', 'персонажи', 'npc', 'нпс'],
  // Персонажи игроков: листы и портреты, в бою — сторона «партия».
  party: ['party', 'партия', 'игроки', 'players', 'pc'],
  maps: ['maps', 'карты'],
  music: ['music', 'музыка', 'audio', 'звуки'],
  backgrounds: ['backgrounds', 'фоны', 'locations', 'локации'],
  // Раздаточные материалы: записки, улики, письма — показываются игрокам поверх всего.
  handouts: ['handouts', 'раздатка', 'раздатки', 'улики', 'записки', 'clues'],
  // Карточки монстров и NPC (файлы .json), портреты к ним можно класть рядом.
  bestiary: ['monsters', 'bestiary', 'бестиарий', 'монстры', 'creatures', 'существа'],
  // Справочник (Markdown-файлы): заклинания, предметы, черты, правила, заметки. Приключению сама не создаётся.
  compendium: ['compendium', 'справочник', 'reference', 'wiki'],
  // Журнал мастера (Markdown-файлы): заметки к приключению, текст для зачитывания, итоги сессий, идеи.
  // Приключению сама не создаётся — появляется с первой заметкой.
  journal: ['journal', 'журнал', 'заметки', 'notes'],
};

export const roleName = (name: string) => name.normalize('NFC').trim().toLowerCase();

// Названия, которые задал пользователь (настройки приложения). Ядро ставит их при запуске и после изменения,
// окна — из состояния vault.roles при каждом обновлении. Пустой или пропущенный список — названия по умолчанию.
let current: RoleNames = DEFAULT_ROLES;

export function setRoleNames(custom: Partial<RoleNames> | null | undefined): RoleNames {
  const out = { ...DEFAULT_ROLES };
  for (const role of Object.keys(DEFAULT_ROLES) as FolderRole[]) {
    const names = [...new Set((custom?.[role] ?? []).map(roleName).filter(Boolean))];
    if (names.length) out[role] = names;
  }
  current = out;
  return out;
}

export const roleNames = (): RoleNames => current;

export function folderRole(name: string): FolderRole | null {
  const n = roleName(name);
  for (const [role, names] of Object.entries(current) as [FolderRole, string[]][]) {
    if (names.includes(n)) return role;
  }
  return null;
}

// The picture of a map's roofs (maps/types.ts MapCover): beside the map, not a picture of its own.
export const COVER_SUFFIX = '.cover.png';

export function fileKind(name: string): FileKind | null {
  if (name.toLowerCase().endsWith(COVER_SUFFIX)) return null;
  if (name.toLowerCase().endsWith('.note.json')) return 'note';
  if (name.toLowerCase().endsWith('.sketch.json')) return 'sketch';
  const ext = extname(name);
  if (IMAGE_EXT.includes(ext)) return 'image';
  if (VIDEO_EXT.includes(ext)) return 'video';
  if (AUDIO_EXT.includes(ext)) return 'audio';
  return null;
}

export const basename = (p: string) => p.slice(p.lastIndexOf('/') + 1);
export const dirname = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

// Файл переименовали: путь from -> to во всём состоянии (строки целиком и ключи объектов — сцены, подборки,
// разметка карт, порядок плиток, на экране). Прочие строки (названия, тексты) не трогаются.
export function renamePath<T>(value: T, from: string, to: string): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v === from ? to : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k === from ? to : k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

// Имя файла из названия, которое ввёл пользователь: без запрещённых символов и пробелов по краям.
export const safeFileName = (name: string) =>
  name
    .replace(/[/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

function extname(name: string) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i).toLowerCase() : '';
}

// Папки с данной ролью на любой глубине и где они лежат: «Проклятие Страда / Глава 1» (корень — название
// хранилища). Вложенные папки внутри такой папки входят в неё же. Порядок — по пути.
export interface RoleFolder {
  folder: VaultFolder;
  title: string;
}

export function roleFolders(tree: VaultFolder, role: FolderRole, vaultName: string): RoleFolder[] {
  const out: RoleFolder[] = [];
  const visit = (f: VaultFolder) => {
    if (f.path && folderRole(f.name) === role) {
      const where = dirname(f.path);
      out.push({ folder: f, title: where ? where.split('/').join(' / ') : vaultName });
      return;
    }
    f.folders.forEach(visit);
  };
  visit(tree);
  const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
  return out.sort((a, b) => collator.compare(a.title, b.title));
}

// Обходит папку и все вложенные.
export function walk(folder: VaultFolder, fn: (f: VaultFolder) => void) {
  fn(folder);
  for (const sub of folder.folders) walk(sub, fn);
}

export function findFolder(root: VaultFolder, path: string): VaultFolder | null {
  if (path === root.path) return root;
  for (const sub of root.folders) {
    if (path === sub.path || path.startsWith(sub.path + '/')) return findFolder(sub, path);
  }
  return null;
}

// Все файлы папки, включая вложенные.
export const visualFiles = (folder: VaultFolder) => allFiles(folder).filter(f => f.kind === 'image' || f.kind === 'video');

export function allFiles(folder: VaultFolder, kind?: FileKind): VaultFile[] {
  const out: VaultFile[] = [];
  walk(folder, (f) => out.push(...(kind ? f.files.filter((x) => x.kind === kind) : f.files)));
  return out;
}

// «Глава 1/characters/староста_гилберт.jpg» -> «Староста Гилберт». Имя, где уже есть заглавные буквы («Таверна
// Сытый гусь.png» — так его назвал мастер), остаётся как написано.
export function prettyName(path: string): string {
  // A note or a canvas: «Name.note.json» — the double extension goes too.
  const file = basename(path).replace(/\.(note|sketch)\.json$/i, '.json');
  const i = file.lastIndexOf('.');
  const name = (i > 0 ? file.slice(0, i) : file)
    .normalize('NFC')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (name !== name.toLowerCase()) return name;
  return name
    .split(' ')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ');
}

// Название трека: «01_дорога_в_баровию.mp3» -> «Дорога в баровию». Номер в начале нужен только для порядка.
export function trackName(path: string): string {
  const builtin = builtinSoundTitle(path);
  if (builtin) return builtin;
  const file = basename(path);
  const i = file.lastIndexOf('.');
  const name = (i > 0 ? file.slice(0, i) : file)
    .normalize('NFC')
    .replace(/_+/g, ' ')
    .replace(/^\d+\s*[-.)]?\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name ? name[0]!.toUpperCase() + name.slice(1) : file;
}

// Картинка из хранилища: sg-asset://v/<путь>
export const vaultUrl = (path: string) => 'sg-asset://v/' + encodeURIComponent(path);

// Картинка может лежать и в библиотеке карточек (общей для всех кампаний). Такие пути пишутся с приставкой:
// «library:images/вождь.png». Так их можно показывать игрокам и ставить в инициативу наравне с картинками хранилища.
export const LIBRARY = 'library:';
export const isLibraryAsset = (path: string) => path.startsWith(LIBRARY);
export const libraryAsset = (rel: string) => LIBRARY + rel;
// Встроенные звуки приложения — «sound:…» (shared/sounds.ts).
export const assetUrl = (path: string) =>
  isLibraryAsset(path)
    ? 'sg-asset://l/' + encodeURIComponent(path.slice(LIBRARY.length))
    : path.startsWith('sound:')
      ? 'sg-asset://s/' + encodeURIComponent(path.slice('sound:'.length))
      : vaultUrl(path);

// Миниатюра картинки для плиток и списков (ширина в точках; ядро делает копии 128, 256, 512 и 1024 и кэширует).
// На экране игроков — только полные картинки.
export const thumb = (url: string, width: number, alpha = false) => {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return `${url}?w=${Math.round(width * dpr)}${alpha ? '&a=1' : ''}`;
};
