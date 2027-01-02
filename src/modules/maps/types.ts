import type { CardRef, CardSide } from '../../shared/cards';
import type { PinZone } from './pinZone';
import type { PinIcon } from './icons';
import type { GridShape } from './grid';

// Карты. Все координаты — доли размера карты (0..1): x — от ширины, y — от высоты.
// Так данные не зависят от разрешения картинки.

// Прямоугольник карты, который видят игроки.
export interface MapView {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FogMode = 'reveal' | 'hide';

// Операция тумана: открыть или скрыть кистью (ломаная с радиусом) или прямоугольником.
export type FogOp =
  | { mode: FogMode; kind: 'brush'; r: number; points: number[] } // r — доля ширины; points — [x0, y0, x1, y1, …]
  | { mode: FogMode; kind: 'rect'; x: number; y: number; w: number; h: number }
  // Many rectangles as one step: the shape of a room ([x, y, w, h, …]).
  | { mode: FogMode; kind: 'rects'; rects: number[] };

export interface Fog {
  // С чего начинается туман: всё скрыто или всё открыто. Дальше применяются операции по порядку.
  base: 'hidden' | 'revealed';
  ops: FogOp[];
}

export interface Grid {
  on: boolean;
  // Сколько клеток укладывается по ширине карты.
  cells: number;
  // Сдвиг сетки в долях клетки (0..1), чтобы совпала с нарисованной на карте.
  ox?: number;
  oy?: number;
  // Squares (none) or hexes: pointy-top or flat-top (grid.ts).
  shape?: GridShape;
  // Line width in screen pixels (1 — thin), colour '#rrggbb' and opacity 0..1; none — black, 1 px, 0.35.
  width?: number;
  color?: string;
  alpha?: number;
}

export const GRID_STYLE = { width: 1, color: '#000000', alpha: 0.35 };

// Метка мастера на карте: что где находится. Игроки видят только отмеченные «игрокам» — название, без заметки
// (и поверх тумана: раз мастер показал, место им известно).
export interface MapPin {
  id: string;
  x: number;
  y: number;
  title: string;
  // Заметка только для мастера.
  note: string;
  color: PinColor;
  // Значок в головке булавки (нет — просто булавка).
  icon?: PinIcon;
  // Связанные карточки (трактирщик таверны, жрец храма): открываются из метки. Игроки их не видят.
  cards?: CardRef[];
  // Только мастер запускает сцену отдельной кнопкой.
  sceneId?: string | null;
  // Manual scene links never opt into automatic playback.
  trigger?: PinZone & {
    repeat: boolean;
    spent: boolean;
    sfx: string | null;
    scene: boolean;
    wholeParty?: boolean;
    destination?: { path: string; pinId: string } | null;
  } | null;
  // Store height/width so playback works with the editor closed.
  sound?: PinZone & { path: string; volume: number; aspect: number } | null;
  shown: boolean;
  // The room a generated map's pin stands for: its button lifts the fog there ([x, y, w, h, …], a 'rects' fog op).
  area?: number[];
}

export const PIN_COLORS = {
  red: '#e04545',
  gold: '#e8b94a',
  green: '#4caf6a',
  blue: '#4f8de8',
  violet: '#9a6cf0',
  white: '#e8e8e8',
} as const;
export type PinColor = keyof typeof PIN_COLORS;

// Жетон на карте: участник боя или кто-то ещё. Размер — в клетках сетки (1 — средний, 2 — большой…).
// Если жетон из боя (combatant), имя, портрет, сторона, ранения и «спрятан» берутся из инициативы, пока участник
// там есть; свои поля — копия на момент добавления.
export interface MapToken {
  // Grid cells. A missing sight range inherits the map's party radius.
  sightRange?: number | null;
  darkvision?: number;
  // Radius in grid cells. Keep settings when the torch is extinguished.
  torch?: { lit: boolean; radius: number; color: string };
  id: string;
  x: number;
  y: number;
  size: number;
  name: string;
  portrait: string | null;
  side: CardSide;
  // Спрятан от игроков.
  hidden: boolean;
  combatant?: string;
}

// What lies over part of the map (0.110): a roof; later a storey over a storey. Its picture is a PNG of the map's size,
// clear where it does not cover, a file «Name.cover.png» beside the map (COVER_SUFFIX: not a map of its own) (one picture may serve several covers: the roofs of a town); `area` — the part it covers
// ([x, y, w, h, …] in shares of the map, as a 'rects' fog op). Lifted — the players see what is under it.
export interface MapCover {
  id: string;
  image: string;
  area: number[];
  title?: string;
  lifted: boolean;
  // A level underground: shown only when the GM has gone down to it (`lifted` — gone down), over the map.
  below?: boolean;
}

export interface MapData {
  tactics?: import('./tactics').Tactics;
  weather?: import('./weather').Weather;
  // Map geometry shared across scenes. 'hide' removes the effects, never the map.
  effectMask?: FogOp[];
  fog: Fog;
  view: MapView;
  grid: Grid;
  pins: MapPin[];
  tokens: MapToken[];
  // Масштаб жетонов на этой карте: 1 — жетон 1×1 размером с клетку сетки.
  tokenScale?: number;
  // Roofs and the like over parts of the map, drawn in order.
  covers?: MapCover[];
}

export interface MapsState {
  history?: Record<string, { undo: boolean; redo: boolean }>;
  video?: import('../../shared/video').Playback;
  // Карта на экране игроков.
  current: string | null;
  // Данные всех карт, которые открывали, по пути в хранилище.
  maps: Record<string, MapData>;
  // Туман новой карты: скрыть всё (игроки видят только открытое) или ничего не скрывать.
  defaultFog: 'hidden' | 'revealed';
  // Размер меток на экране игроков (1 — обычный).
  pinSize: number;
}

export const FULL_VIEW: MapView = { x: 0, y: 0, w: 1, h: 1 };
