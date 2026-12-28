import type { AdvancementChange } from './advancement';
import type { PlayerView } from './players';

export type RelayDelivery = {
  type: 'draft';
  token: string;
  id: string;
  changes: AdvancementChange[];
};

export type RelayReceipt = 'received' | 'rejected' | 'busy';
export type RelayMessage =
  | { type: 'sheet'; token: string; view: PlayerView }
  | { type: 'receipt'; token: string; id: string; result: Exclude<RelayReceipt, 'busy'> };

export const RELAY_PROTOCOL = 'scrying-glass-relay-v1';
