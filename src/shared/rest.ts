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
