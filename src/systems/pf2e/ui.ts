// Pathfinder 2e in the control window: add hazards to initiative and claim the core's fantasy generators.
import type { SystemUi } from '../ui';
import { hazardCombatant } from './hazards';

export const pf2eUi: SystemUi = {
  family: 'pf2e',
  // The core's fantasy generators fit Golarion too.
  claims: ['names', 'npc', 'tavern', 'settlement', 'hooks', 'ships', 'orgs'],
  combatantFromEntry: hazardCombatant,
};
