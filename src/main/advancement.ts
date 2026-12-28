import { randomUUID } from 'node:crypto';
import { applyAdvancement, readAdvancement, type AdvancementRequest, type AdvancementResult } from '../shared/advancement';
import type { CardRef } from '../shared/cards';
import { sheetAdvancement } from '../systems/packs';
import type { PackStats } from '../shared/syspack';
import { getCard, saveCard } from './cards';

function target(ref: CardRef) {
  if (ref.scope !== 'vault') return null;
  const card = getCard(ref);
  if (card?.kind !== 'character' || !card.stats || typeof card.stats !== 'object' || Array.isArray(card.stats)) return null;
  const fields = sheetAdvancement(card.system, card.stats);
  return fields.length ? { card, fields, stats: card.stats as PackStats } : null;
}

export function newAdvancement(ref: CardRef, raw: unknown, relayId?: string): AdvancementRequest | null {
  const current = target(ref);
  if (!current) return null;
  const changes = readAdvancement(raw, current.fields, relayId ? undefined : current.stats);
  if (!changes) return null;
  const { card } = current;
  return { id: relayId ?? randomUUID(), ref, name: card.name, system: card.system, lang: card.lang, status: 'pending', changes, ...(relayId ? { relay: true } : {}) };
}

export function acceptAdvancement(request: AdvancementRequest): AdvancementResult {
  const current = target(request.ref);
  if (!current || current.card.system !== request.system) return 'unavailable';
  const stats = applyAdvancement(current.fields, current.stats, request.changes);
  if (!stats) return 'conflict';
  saveCard(request.ref.scope, { ...current.card, stats });
  return 'ok';
}
