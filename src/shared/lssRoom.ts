export const lssConditions = [
  'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
  'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious',
] as const;
export type LssCondition = typeof lssConditions[number];
export type SpellChargeCommand = { type: 'spell.charge.spend'; spellId: string };
export type SheetAction =
  | SpellChargeCommand
  | { type: 'hp.current.reset' }
  | { type: 'hp.temp.set'; amount: number }
  | { type: 'condition.add' | 'condition.remove'; condition: LssCondition }
  | { type: 'exhaustion.adjust'; delta: -1 | 1 }
  | { type: 'resource.current.adjust'; resourceId: string; delta: -1 | 1 }
  | { type: 'resource.current.reset'; resourceId: string };
export type ResourceCommand = Extract<SheetAction, { type: 'resource.current.adjust' | 'resource.current.reset' }>;
export type CombatCommand = number | SheetAction;

// The transport handles identity, freshness, permissions and retries. The active
// system owns the interpretation of a sheet and the allowed edits to its fields.
export interface RoomRules {
  snapshot(raw: unknown): Pick<RoomMember, 'current' | 'max' | 'temp' | 'ac' | 'level' | 'details' | 'deathSaves'>;
  sheetAction(member: RoomMember, command: SheetAction): SheetAction | undefined;
  restExpectation(member: RoomMember, command: CombatCommand): string;
}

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

// Preserve the previously saved true (all) and false (manual) settings.
export type SheetMode = boolean | 'smart';
export type SheetWindowAction = 'prepare' | 'open' | 'hide' | 'show' | 'reload' | 'close';
export interface SheetWindowStatus {
  id: string;
  hidden: boolean;
  phase: 'queued' | 'loading' | 'starting' | 'loaded' | 'retry' | 'failed';
}
export interface RoomView {
  activity?: RoomActivityView;
  autoSheet?: SheetMode;
  onDemand?: string[];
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

export type RoomAction = 'autoSheetSmart' | 'autoSheetOn' | 'autoSheetOff' | 'connect' | 'connectCommands' | 'disconnect' | 'cancel' | 'enableHealth' | 'disableHealth';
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
  charges?: { id: string; name: string; current: number; max: number }[];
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
export const linkedId = (card: Pick<Card, 'links' | 'roomCharacter' | 'roomDetached'>) =>
  card.roomDetached ? undefined : card.roomCharacter || card.links?.['lss'];

export const canLinkMember = (card: Pick<Card, 'links' | 'roomCharacter' | 'roomDetached'>, id: string) =>
  !linkedId(card) && (!card.links?.['lss'] || card.links['lss'] === id);
export const roomCandidate = (c: CardSummary, adventure: string, system: string) =>
  c.kind === 'character' && c.system === system && c.ref.scope === 'vault' && !!c.folder?.startsWith(adventure + '/');

// A detached import keeps its original identity. Local sheets can choose any
// unclaimed member, but a paused link still reserves that member.
export function roomChoices(card: Card, room: RoomView, cards: CardSummary[]) {
  const adventure = room.adventure;
  if (!adventure || room.status !== 'live' || linkedId(card)) return [];
  const taken = new Set(cards.filter(c => roomCandidate(c, adventure, card.system)).map(linkedId));
  return room.members.filter(m => canLinkMember(card, m.id) && !taken.has(m.id));
}

// Control window only. No raw API responses or sheet contents in the log.
export type LoggedCommand = number | Exclude<SheetAction, ResourceCommand | SpellChargeCommand>
  | { type: 'spell.charge.spend'; spell: string }
  | { type: 'resource.current.adjust'; resource: string; delta: -1 | 1 }
  | { type: 'resource.current.reset'; resource: string };
export type RoomEvent = { at: number } & (
  | { kind: 'online' | 'interrupted' | 'restored' }
  | { kind: 'joined' | 'left' | 'stale' | 'fresh'; name: string }
  | { kind: 'command'; member: string; name: string; command: LoggedCommand; result: HealthResult }
);
export interface RoomActivityView {
  roster: { id: string; name: string; received?: number }[];
  events: RoomEvent[];
}
