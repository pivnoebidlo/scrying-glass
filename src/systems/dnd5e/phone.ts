import type { PhoneUi } from '../sheets';
import { isCharacter } from './character';

export const phone: PhoneUi = {
  supports: isCharacter,
  sheet: () => import('./CharacterSheet.svelte'),
  editor: () => import('./CharacterEditor.svelte'),
};
