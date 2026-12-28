export const lssConditions = [
  'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
] as const;
export type LssCondition = typeof lssConditions[number];
export type SheetAction =
  | { type: 'hp.current.reset' }
  | { type: 'hp.temp.set'; amount: number }
  | { type: 'condition.add' | 'condition.remove'; condition: LssCondition }
  | { type: 'exhaustion.adjust'; delta: -1 | 1 }
  | { type: 'resource.current.adjust'; resourceId: string; delta: -1 | 1 }
  | { type: 'resource.current.reset'; resourceId: string };
export type ResourceCommand = Extract<SheetAction, { type: 'resource.current.adjust' | 'resource.current.reset' }>;
export type CombatCommand = number | SheetAction;

export interface RoomMember {
  localInspiration?: boolean;
  deathSaves?: { success: number; failure: number };
  actions?: string[];
  id: string;
  name: string;
  freshness: 'missing' | 'stale' | 'current';
  current?: number;
  max?: number;
  temp?: number;
  ac?: number;
  level?: number;
  details?: RoomDetails;
  version?: string;
  damage?: boolean;
  heal?: boolean;
}

export type SheetWindowAction = 'open' | 'hide' | 'show' | 'reload' | 'close';
export interface SheetWindowStatus {
  id: string;
  hidden: boolean;
  phase: 'queued' | 'loading' | 'starting' | 'loaded' | 'retry' | 'failed';
}
export interface RoomView {
  autoSheet?: boolean;
  sheetWindows?: SheetWindowStatus[];
  adventure?: string;
  code?: string;
  status: 'idle' | 'waiting' | 'connecting' | 'live' | 'retry' | 'denied' | 'failed' | 'storage';
  members: RoomMember[];
  write?: boolean;
  targets?: Record<string, string>;
  conditionTargets?: Record<string, string>;
  pending?: string[];
  commandError?: boolean;
}
// A paused card has no link. During reconnect keep its remote controls locked until the roster returns.
export function usesRoomConditions(room: RoomView | undefined, id: string | undefined) {
  return !!(id && room && room.status !== 'idle' && (room.status !== 'live' || room.members.some(m => m.id === id)));
}

export type RoomAction = 'autoSheetOn' | 'autoSheetOff' | 'connect' | 'disconnect' | 'cancel' | 'enableHealth' | 'disableHealth';
export type HealthResult = 'saved' | 'unchanged' | 'delayed' | 'limited' | 'unknown' | 'rejected' | 'unavailable';

export interface RoomDetails {
  race?: string;
  className?: string;
  xp?: number;
  inspiration?: boolean;
  speed?: number;
  initiative?: number;
  hitDie?: string;
  hitDice?: { current: number; max: number; multi: boolean };
  modifiers?: Record<string, number>;
  scores: Record<string, number>;
  saves: Record<string, number>;
  passives: Record<string, number>;
  skills: Record<string, { modifier: number; proficiency?: number }>;
  attacks?: { name: string; bonus: string; damage: string; notes?: string }[];
  spells?: { name: string; level: number }[];
  slots?: { level: number; amount: number; filled?: number; pact: boolean }[];
  dc?: number;
  spellAttack?: number;
  conditions?: { id: LssCondition; locked: boolean }[];
  exhaustion?: number;
  resources: { id?: string; name: string; current: number; max?: number }[];
  coins: Record<string, number>;
}

export interface RoomCardAction {
  adventure: string;
  member: string;
  action: 'create' | 'link' | 'unlink' | 'pause' | 'resume';
  card?: string;
}

import type { Card, CardSummary } from './cards';
export const linkedId = (card: Pick<Card, 'links' | 'roomCharacter'>) => card.roomCharacter || card.links?.['lss'];
export const roomCandidate = (c: CardSummary, adventure: string, system: string) =>
  c.kind === 'character' && c.system === system && c.ref.scope === 'vault' && !!c.folder?.startsWith(adventure + '/');
