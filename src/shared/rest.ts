import type { Card, CardRef } from './cards';
import type { Health } from './health';
import type { PlayerUsage } from './players';

export interface RestRequest {
  type: 'rest';
  kind: 'short' | 'long';
  rolls: number[];
  total?: { healing: number; dice: number };
  before: Health;
  spent: number;
  counters: number[];
}
export interface RestTarget { ref: CardRef; request: RestRequest }
export interface RestCandidate {
  remote?: import('./lssRoom').RoomMember;
  linked?: boolean;
  ref: CardRef; card: Card; hp?: Health; usage: PlayerUsage }
export interface RestResult { hp: Health; usage: PlayerUsage }
export type RestRule = (stats: unknown, hp: Health, usage: PlayerUsage, request: RestRequest) => RestResult | undefined;

// Compare only the fields used for this step. Earlier steps may already have advanced the sheet revision.
export function restExpectation(member: import('./lssRoom').RoomMember, command: import('./lssRoom').CombatCommand) {
  const d = member.details;
  if (typeof command === 'number' || command.type === 'hp.current.reset')
    return JSON.stringify([member.current, member.max, member.level, d?.hitDice, d?.hitDie, d?.modifiers?.['con'], d?.scores['con']]);
  if (command.type === 'hp.temp.set') return JSON.stringify([member.temp]);
  if (command.type === 'exhaustion.adjust') return JSON.stringify([d?.exhaustion]);
  if (command.type === 'resource.current.reset') return JSON.stringify([d?.resources.find(r => r.id === command.resourceId)]);
  return '';
}
