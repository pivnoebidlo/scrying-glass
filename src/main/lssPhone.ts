import type { Card } from '../shared/cards';
import { linkedId, usesRoomConditions, type RoomMember, type RoomView } from '../shared/lssRoom';
import type { PhoneSheet } from '../shared/players';
import { importersOf } from '../systems';

// Current room only. A transient reconnect must not silently switch a phone to editable local slots.
export class PhoneRoom {
  private last = new Map<string, RoomMember>();
  private room?: RoomView;
  private vault?: string | null;
  private cache = new WeakMap<Card, { source: RoomMember; sheet: PhoneSheet }>();

  update(vault: string | null, room: RoomView) {
    if (vault !== this.vault || room.adventure !== this.room?.adventure || room.code !== this.room?.code ||
        !room.code || room.status === 'idle') this.last.clear();
    this.vault = vault;
    this.room = room;
    if (room.status !== 'live') return;
    const ids = new Set(room.members.map(m => m.id));
    for (const id of this.last.keys()) if (!ids.has(id)) this.last.delete(id);
    for (const m of room.members) if (m.freshness === 'current' && m.details) this.last.set(m.id, m);
  }

  usesRoom(card: Card, folder: string | undefined) {
    const id = linkedId(card);
    const room = this.room;
    return !!(id && !card.roomPaused && room?.adventure && folder?.startsWith(room.adventure + '/') &&
      usesRoomConditions(room, id));
  }

  memberWithWriteAccess(id: string) {
    if (!this.room?.write || this.room.status !== 'live') return;
    return this.room.members.find(m => m.id === id);
  }

  pending(id: string) { return !!this.room?.pending?.includes(id); }

  sheet(card: Card, folder: string | undefined, adventure: string | null | undefined, system: string): PhoneSheet | undefined {
    const id = linkedId(card);
    if (!id || !adventure || this.room?.adventure !== adventure || !folder?.startsWith(adventure + '/') ||
        card.system !== system || card.kind !== 'character' || card.roomPaused) return;
    const source = this.last.get(id);
    if (!source?.details) return;
    const stale = this.room.status !== 'live' || !this.room.members.includes(source);
    const cached = this.cache.get(card);
    if (cached?.source === source && cached.sheet.stale === stale) return cached.sheet;
    const stats = importersOf(system).find(i => i.id === 'lss')?.roomStats?.(source, card.stats);
    if (!stats) return;
    const d = source.details;
    // Explicit player projection. No roster, invitation code, action permissions or resource IDs.
    const sheet: PhoneSheet = {
      stale, system, stats, current: source.current, max: source.max, temp: source.temp,
      details: {
        coins: d.coins, modifiers: d.modifiers, skills: d.skills, saves: d.saves, passives: d.passives, slots: d.slots, spells: d.spells,
        conditions: d.conditions, exhaustion: d.exhaustion,
        resources: d.resources.map(({ name, current, max }) => ({ name, current, max })),
      },
    };
    this.cache.set(card, { source, sheet });
    return sheet;
  }
}
