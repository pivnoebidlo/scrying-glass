import type { RoomView } from '../../shared/lssRoom';
import type { InitiativeState } from './types';

export type InspirationEdit = { adventure: string; member: string; source: boolean; value: boolean };

// Keep a local exception only until the external sheet agrees with it.
export function setInspiration(s: InitiativeState, edit: InspirationEdit) {
  const { adventure, member, source, value } = edit;
  if (!member || !adventure || typeof source !== 'boolean' || typeof value !== 'boolean') return s;
  const entries = (s.inspiration ?? []).filter(e => e.adventure !== adventure || e.member !== member);
  if (value !== source) entries.push({ adventure, member, source, value });
  return { ...s, inspiration: entries };
}

export function syncInspiration(s: InitiativeState, room: RoomView) {
  if (!s.inspiration?.length || room.status !== 'live') return s;
  const entries = s.inspiration.filter(e => e.adventure !== room.adventure ||
    !room.members.some(m => m.id === e.member && m.freshness === 'current' && m.details?.inspiration === e.value));
  return entries.length === s.inspiration.length ? s : { ...s, inspiration: entries };
}

// Only the projected view changes. Never send a command or edit the snapshot used for LSS receipts.
export function withInspiration(room: RoomView, entries: InitiativeState['inspiration']) {
  if (!entries?.length) return room;
  const members = room.members.map(m => {
    const local = entries.find(e => e.adventure === room.adventure && e.member === m.id);
    if (!local || !m.details || m.details.inspiration !== local.source) return m;
    return { ...m, localInspiration: true, details: { ...m.details, inspiration: local.value } };
  });
  return { ...room, members };
}
