import type { CardRef, CardSide } from '../../shared/cards';
import type { Loc } from '../../shared/syspack';

export type Side = CardSide;
export { SIDE_TITLES as SIDES } from '../../shared/cards';

export interface DeathSaves { success: number; failure: number }

export interface Combatant {
  inspired?: boolean;
  focus?: { checks: number[]; remote?: { id: string; current: number; temp: number; max: number } };
  // The last external values let the GM keep a local correction across unrelated sheet updates.
  deathSaves?: DeathSaves & { excess?: number; massive?: boolean; lss?: DeathSaves & { id: string } };
  id: string;
  name: string;
  // Результат броска инициативы (null — ещё не бросали).
  init: number | null;
  // Бонус инициативы: для броска за противников и при равенстве.
  bonus: number;
  hp: number | null;
  tempHp?: number;
  maxHp: number | null;
  ac: number | null;
  side: Side;
  // Картинка из хранилища или библиотеки карточек («library:…»).
  portrait: string | null;
  // Из какой заготовки боя пришёл (startEncounter): подборка правой панели отмечает идущий бой.
  encounter?: string;
  // Спрятан от игроков (засада, невидимка).
  hidden: boolean;
  // Не показывать игрокам его ранения (портрет не краснеет), даже если ранения включены в настройках.
  hideWounds?: boolean;
  // Состояния D&D или аспекты Fate — что предлагать, решает система приключения.
  conditions: string[];
  // Fate: дорожки стресса и последствия (у D&D их нет).
  stress?: StressTrack[];
  consequences?: Consequence[];
  // Numbers of a system pack in the tracker, current and maximum.
  attrs?: AttrScore[];
  // The one of them that takes the damage past health; at 0 the combatant is down (TrackerSpec.overflow).
  overflow?: string;
  // A system pack's text cells in the tracker (Fate consequences): by the field's key.
  texts?: Record<string, string>;
  // Выведен из боя (Fate: «taken out»); у D&D побеждённого определяют хиты.
  out?: boolean;
  // Карточка из бестиария, если участник добавлен оттуда (открыть статблок).
  card?: CardRef | null;
  // A compendium entry playing its own turns (for example, a complex hazard).
  entry?: { path: string; title: string; rank: number | null; initiativeSkill?: Loc };
}

// Дорожка стресса: клетки 1, 2, 3… (отмеченная клетка N поглощает N сдвигов).
export interface StressTrack {
  // 'physical', 'mental' или свой ключ; подпись — `trackTitle`.
  id: string;
  boxes: boolean[];
  // The boxes the card has marked: what the track holds while nothing is marked at the table.
  base?: number;
}

export interface AttrScore {
  // 'str', 'dex', 'wil'.
  id: string;
  value: number;
  max: number;
}

// Последствие: ячейка на столько-то сдвигов (2 — лёгкое, 4 — среднее, 6 — тяжёлое) и его текст-аспект.
export interface Consequence {
  shift: number;
  text: string;
}

// Заготовка боя: участники, подготовленные заранее («Крысы в башне»). «В бой» добавляет их к текущему бою.
export interface Encounter {
  id: string;
  name: string;
  // Приключение, к которому относится (null — общая).
  adventure: string | null;
  combatants: Combatant[];
}

export interface InitiativeState {
  // Vault card IDs and standalone portrait paths selected for each adventure.
  rosters?: Record<string, string[]>;
  inspiration?: import('./inspiration').InspirationEdit[];
  sheetConditions?: Record<string, string[]>;
  health?: Record<string, import('../../shared/health').Health>;
  // Display-only labels, never persisted or copied into encounter templates.
  displayConditions?: Record<string, string[]>;
  combatants: Combatant[];
  encounters: Encounter[];
  // Чей ход (id). null — бой не начат.
  turn: string | null;
  round: number;
  // Показывать полосу очерёдности на экране игроков.
  showToPlayers: boolean;
  // Вид полосы на экране игроков.
  display: StripSettings;
  // Партия для расчёта сложности, если героев нет ни в бою, ни в приключении, и уровень героев без листа.
  party: { size: number; level: number };
}

export interface StripSettings {
  // Масштаб портретов и подписей (1 — исходный размер).
  size: number;
  names: boolean;
  // Краснеть портрету по мере ранений (игроки видят, насколько ранен противник).
  wounds: boolean;
  // Где полоса на экране игроков.
  position: StripPosition;
}

export type StripPosition = 'top' | 'bottom' | 'left' | 'right';
