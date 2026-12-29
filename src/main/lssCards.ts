import type { Card, CardRef } from '../shared/cards';
import type { RoomCardAction, RoomMember } from '../shared/lssRoom';
import type { CardImporter } from '../systems/importer';
import { getCard, importCardImage, listCards, saveCard, updateSheetStats } from './cards';
import { safeFileName } from '../shared/vault';
import { canLinkMember, linkedId, roomCandidate } from '../shared/lssRoom';

async function portrait(value: string | undefined) {
  if (!value) return;
  const max = 4 * 1024 * 1024;
  try {
    let bytes: Buffer;
    if (value.startsWith('data:image/jpeg;base64,') && value.length < max * 1.4) {
      bytes = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
    } else {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !(url.hostname === 'longstoryshort.app' || url.hostname.endsWith('.longstoryshort.app'))) return;
      const response = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: 'error' });
      if (!response.ok || !response.body) return;
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > max) return;
        chunks.push(Buffer.from(chunk));
      }
      bytes = Buffer.concat(chunks);
    }
    if (bytes.length <= max && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return bytes;
  } catch { /* A missing avatar does not prevent adding the sheet. */ }
}

// Existing links can predate wallet support or first receive amounts after reconnect.
export function initializeRoomWallets(adventure: string, system: string, members: RoomMember[], importer?: CardImporter) {
  if (!importer?.initWallet) return;
  for (const summary of listCards()) {
    if (summary.roomPaused || !roomCandidate(summary, adventure, system)) continue;
    const id = linkedId(summary);
    const member = id && members.find(m => m.id === id && m.freshness === 'current');
    if (!member || !member.details) continue;
    const card = getCard(summary.ref);
    if (!card) continue;
    const next = importer.initWallet(member, card.stats);
    if (next !== card.stats) updateSheetStats(summary.ref, card.stats, next);
  }
}

interface Context {
  member?: RoomMember;
  importer: CardImporter;
  system: string;
  folder?: string;
  avatar?: string;
  root: string;
}

export async function roomCard(request: RoomCardAction, context: () => Context | null): Promise<CardRef | null> {
  const first = context();
  if (!first) return null;
  const { action, member: id, adventure } = request;
  const image = action === 'create' ? await portrait(first.avatar) : undefined;
  // Recheck the active room and latest cards after any network wait, including double clicks.
  const now = context();
  if (!now || first.root !== now.root || first.system !== now.system) return null;
  const { importer, member, system, folder } = now;
  const candidates = listCards().filter(c => roomCandidate(c, adventure, system));
  const taken = candidates.some(c => linkedId(c) === id);
  if (action === 'create') {
    if (taken || candidates.some(c => c.links?.['lss'] === id) || !folder || !importer.roomStats || !member?.details || member.freshness !== 'current') return null;
    const name = member.name.trim() || importer.title;
    const card: Card = {
      format: 1, id: '', kind: 'character', system, lang: 'ru', name, side: 'party',
      portraits: [], tags: [], notes: '', stats: importer.roomStats(member),
      links: { [importer.id]: id }, source: { title: importer.title, url: importer.url?.(id) },
    };
    if (image) {
      const filename = safeFileName(name).slice(0, 100) + '.jpg';
      const path = importCardImage('vault', { data: { name: filename, data: image } }, folder);
      if (path) card.portraits.push(path);
    }
    return saveCard('vault', card, folder);
  }
  const summary = candidates.find(c => c.ref.id === request.card);
  const card = summary && getCard(summary.ref);
  if (!card) return null;
  const changed = { ...card };
  if (action === 'link') {
    if (taken || !canLinkMember(card, id) || !member) return null;
    if (!card.links?.['lss']) changed.roomCharacter = id;
    delete changed.roomDetached;
    delete changed.roomPaused;
  } else {
    if (linkedId(card) !== id) return null;
    if (action === 'unlink') {
      if (card.links?.['lss']) changed.roomDetached = true;
      delete changed.roomCharacter;
      delete changed.roomPaused;
    } else if (action === 'resume') delete changed.roomPaused;
    else if (action === 'pause') changed.roomPaused = true;
    else return null;
  }
  if (!changed.roomPaused && linkedId(changed) === id && member && importer.initWallet)
    changed.stats = importer.initWallet(member, changed.stats);
  return saveCard('vault', changed);
}
