// Карточки: монстры, NPC, персонажи. Общая обёртка одинакова для любой ролевой системы,
// блок stats описывает система (src/systems/<система>/). Только типы и чистые функции.
import { t } from './i18n';
import { assetUrl, libraryAsset } from './vault';
import type { InventoryItem } from './inventory';


export type CardKind = 'monster' | 'npc' | 'character';

// На чьей стороне существо в бою (для трекера инициативы). Её можно поменять при добавлении и в самом бою.
export type CardSide = 'party' | 'ally' | 'neutral' | 'enemy';
// Подписи сторон (обводка на экране игроков: партия — золотая, союзник — синяя, нейтрал — серая, противник — красная).
// Side titles in the interface language (getters: read at the moment of use).
export const SIDE_TITLES: Record<CardSide, string> = {
  get party() {
    return t('side.party');
  },
  get ally() {
    return t('side.ally');
  },
  get neutral() {
    return t('side.neutral');
  },
  get enemy() {
    return t('side.enemy');
  },
};
// Если в карточке не указано: персонажи игроков — партия, NPC — союзники, монстры — противники.
export const defaultSide = (kind: CardKind): CardSide => (kind === 'monster' ? 'enemy' : kind === 'character' ? 'party' : 'ally');

// Где лежит карточка: встроенный SRD (только чтение), библиотека пользователя (общая для всех кампаний)
// или текущее хранилище (папки бестиария приключений).
export type CardScope = 'srd' | 'library' | 'vault';

export interface CardRef {
  scope: CardScope;
  id: string;
}

export interface CardSource {
  title: string;
  license?: string;
  attribution?: string;
  url?: string;
}

export interface Card<S = unknown> {
  // Версия формата файла.
  format: 1;
  id: string;
  kind: CardKind;
  // 'dnd5e-2014', 'dnd5e-2024', …
  system: string;
  // 'en', 'ru', …
  lang: string;
  name: string;
  // Перевод другой карточки или вариант на её основе («вождь огров на основе огра»).
  origin?: { id: string; relation: 'translation' | 'variant' };
  source?: CardSource;
  // Картинки (пути внутри библиотеки или хранилища — смотря где лежит карточка). Первая — основная.
  portraits: string[];
  tags: string[];
  // Описание: внешность, повадки, история. Разметка как в текстах действий.
  description?: string;
  side?: CardSide;
  // Заметки мастера, игроки их не видят.
  notes: string;
  stats: S;
  inventory?: InventoryItem[];
  // Откуда карточка импортирована: по id повторный импорт обновляет её, а не создаёт новую.
  // Ids of the character in other services, by importer ({ lss: '…' }).
  links?: Record<string, string>;
  // Manual room links and pauses are independent of the import source.
  roomCharacter?: string;
  roomPaused?: boolean;
  // Opt out of automatic room matching while keeping the source for manual updates.
  roomDetached?: boolean;
  // Правка встроенной карточки (файл библиотеки): id карточки SRD, которую она заменяет везде (main/cards.ts).
  overrides?: string;
}

export const importId = (card: Pick<Card, 'links' | 'roomCharacter'>, importer: string) =>
  card.links?.[importer] || (importer === 'lss' ? card.roomCharacter : undefined);

// Краткое описание карточки для списков и поиска. Считает ядро, чтобы не гонять в окна полные карточки.
export interface CardSummary extends Pick<Card, 'links' | 'roomCharacter' | 'roomPaused' | 'roomDetached'> {
  ref: CardRef;
  kind: CardKind;
  system: string;
  lang: string;
  name: string;
  origin?: Card['origin'];
  // Для карточек хранилища: папка бестиария или персонажей, где лежит файл (путь внутри хранилища).
  folder?: string;
  // Для карточек хранилища: сам файл карточки (путь внутри хранилища) — чтобы показывать их во «Файлах».
  file?: string;
  side: CardSide;
  tags: string[];
  portrait: string | null;
  // Все портреты карточки как пути для экрана игроков (путь хранилища или «library:…»).
  images: string[];
  // Строка под названием: «Маленькая фея (гоблиноид) · ПО 1/4».
  subtitle: string;
  // Числа для сортировки и фильтров (у D&D — показатель опасности).
  rank: number | null;
  combat: CombatStats;
  // Встроенная карточка, которую поправили (правка лежит в библиотеке).
  edited?: boolean;
}

// То, что нужно трекеру инициативы.
export interface CombatStats {
  hp: number | null;
  ac: number | null;
  initiative: number;
  // Формула хитов для броска, например '3d6'.
  hpFormula?: string;
  // Опыт за победу (для расчёта сложности боя); у персонажей игроков нет.
  xp?: number;
  // Fate: дорожки стресса (сколько клеток) и последствия (на сколько сдвигов каждое).
  // marked — the boxes the sheet has marked (a pack's track: hunger).
  stress?: { id: string; boxes: number; marked?: number }[];
  consequences?: number[];
  // Mausritter: attribute scores (STR, DEX, WIL) — damage past HP goes to STR.
  attrs?: { id: string; value: number }[];
}

// Языки карточек: код -> название на самом языке. Список можно расширять; карточка на языке не из списка
// всё равно откроется и подпишется кодом.
export const LANGUAGES: Record<string, string> = {
  ru: 'Русский', en: 'English', uk: 'Українська', be: 'Беларуская', de: 'Deutsch', fr: 'Français',
  es: 'Español', it: 'Italiano', pt: 'Português', pl: 'Polski', cs: 'Čeština', tr: 'Türkçe',
  ja: '日本語', zh: '中文', ko: '한국어',
};
export const langName = (code: string) => LANGUAGES[code] ?? code;

export const refKey = (r: CardRef) => `${r.scope}:${r.id}`;
export const sameRef = (a: CardRef | null | undefined, b: CardRef | null | undefined) =>
  !!a && !!b && a.scope === b.scope && a.id === b.id;

// Картинка карточки как путь для портретов и инициативы: путь хранилища или «library:…». Портреты
// встроенных карточек тоже лежат в библиотеке.
export const cardAsset = (scope: CardScope, p: string) => (scope === 'vault' ? p : libraryAsset(p));

// Куда копировать картинку для карточки: для встроенных — в библиотеку.
export const imageScope = (scope: CardScope): CardScope => (scope === 'srd' ? 'library' : scope);
export const cardImageUrl = (scope: CardScope, p: string) => assetUrl(cardAsset(scope, p));

// Экспорт персонажа из другого сервиса, у которого уже есть карточка (импорт её не трогает, а спрашивает).
export interface ImportMatch {
  file: string;
  ref: CardRef;
  // The importer that knows the file (systems/importer.ts).
  importer: string;
}

// Что пришло в экспорте (для предпросмотра изменений): stats — лист персонажа системы.
export type { ImportedCard as ImportPreview } from '../systems/importer';
