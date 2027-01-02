// Состояние редактора карт в окне управления: выбранная карта и инструмент.
import type { PinIcon } from '../icons';
import type { PinColor } from '../types';

export type Tool = 'select' | 'pan' | 'reveal' | 'hide' | 'revealRect' | 'hideRect' | 'view' | 'pin' | 'trigger' | 'grid' | 'token' | 'cover' | 'drawTactic';
// The editor's sections: the top row of the toolbar picks one, the row under it holds its options.
export type Tab = 'play' | 'lighting' | 'fog' | 'view' | 'grid' | 'tokens' | 'pins' | 'covers' | 'weather' | 'tactics';

export const ui = $state({
  selected: null as string | null,
  tool: 'token' as Tool,
  tab: 'play' as Tab,
  // «Like mine» held down: players see what the master sees here, following every move and zoom.
  follow: false,
  // Радиус кисти в точках экрана.
  brush: 40,
  // Выбранная метка и открыт ли список меток.
  pin: null as string | null,
  pinList: false,
  // С чем ставятся новые метки: последний выбранный цвет и видят ли их игроки сразу.
  pinColor: 'red' as PinColor,
  pinIcon: 'pin' as PinIcon,
  pinShown: false,
  // Выбранный жетон и открыт ли список жетонов.
  token: null as string | null,
  tokenList: false,
  // Масштаб жетонов, пока ползунок тянут (в ядро уходит, когда отпустят).
  tokenScale: null as number | null,
});
