import type { RoomMember, RoomView, HealthResult } from '../../shared/lssRoom';
import { initWallet } from './wallet';
import { blankCharacter, type Dnd5eCharacter } from './character';
import { ABILITIES, SKILL_ABILITY } from './stats';

// A receipt and its new snapshot can arrive in either order. During that gap
// disable the controls without treating the temporary lack of actions as a failure.
export function trackerHealth(room: RoomView | undefined, member: RoomMember | undefined, result?: HealthResult | 'pending') {
  const busy = result === 'pending' || !!(member && room?.pending?.includes(member.id));
  const ready = !!(room?.status === 'live' && member?.freshness === 'current' &&
    member.current != null && member.max != null && (member.damage || member.heal));
  function status(): HealthResult | 'connecting' | 'retry' | 'pending' | 'updating' | undefined {
    if (room?.status === 'retry' || room?.status === 'connecting') return room.status;
    if (busy) return 'pending';
    if (ready) return result;
    const page = room?.sheetWindows?.find(p => p.id === member?.id);
    if (room?.status === 'live' && page) {
      if (page.phase === 'retry') return 'retry';
      if (page.phase === 'failed') return 'unavailable';
      if (page.phase !== 'loaded') return 'connecting';
    }
    if (room?.status === 'live' && member && member.freshness !== 'current') {
      if (result && result !== 'saved' && result !== 'unchanged') return result;
      return 'updating';
    }
    return 'unavailable';
  }
  return { busy, ready, status: status() };
}

// The HP column already reports shared connection and refresh states. A stale
// snapshot disables condition edits, but does not mean the sheet is offline.
export function conditionNotice(room: RoomView | undefined, row: string, editable: boolean, result?: HealthResult | 'pending') {
  const id = room?.conditionTargets?.[row];
  if (!room || !id) return;
  const shared = room.targets?.[row] === id;
  if (result === 'pending' || room.pending?.includes(id)) return shared ? undefined : 'pending';
  if (result && result !== 'saved') return result;
  const member = room.members.find(m => m.id === id);
  if (room.status === 'live' && member?.freshness === 'current') return editable ? undefined : 'reading';
  if (shared) return;
  if (room.status === 'waiting') return 'connecting';
  const status = trackerHealth(room, member).status;
  return status === 'unavailable' ? 'locked' : status;
}

// The saved card is a fallback. The GM and phone views overlay newer snapshots without modifying it.
export function roomStats(member: RoomMember, base: Dnd5eCharacter = blankCharacter()): Dnd5eCharacter {
  const d = member.details;
  if (!d || member.freshness !== 'current') return base;
  const stats = { ...base, abilities: { ...base.abilities }, skills: { ...base.skills } };
  for (const a of ABILITIES) stats.abilities[a] = d.scores[a] ?? base.abilities[a];
  for (const [id, skill] of Object.entries(d.skills)) {
    if (!Object.hasOwn(SKILL_ABILITY, id) || skill.proficiency === undefined) continue;
    if (skill.proficiency === 0) delete stats.skills[id];
    else stats.skills[id] = skill.proficiency === 2 ? 2 : 1;
  }
  if (base.classes.length <= 1) stats.classes = [{ ...base.classes[0], name: d.className || base.classes[0]?.name || '', level: member.level ?? base.classes[0]?.level ?? 1 }];
  stats.race = d.race ?? base.race;
  stats.xp = d.xp ?? base.xp;
  stats.inspiration = d.inspiration ?? base.inspiration;
  stats.ac = member.ac ?? base.ac;
  stats.hpMax = member.max ?? base.hpMax;
  stats.initiative = d.initiative ?? base.initiative;
  stats.speed = d.speed ?? base.speed;
  stats.hitDie = d.hitDie || base.hitDie;
  stats.attacks = d.attacks ?? base.attacks;
  if (d.spells?.length || d.slots?.length || base.spellcasting) {
    const slots: Record<string, number> = {};
    for (const slot of d.slots ?? []) if (!slot.pact) slots[slot.level] = slot.amount;
    const spells: Record<string, string> = {};
    for (const spell of d.spells ?? []) spells[spell.level] = [spells[spell.level], spell.name].filter(Boolean).join(', ');
    stats.spellcasting = {
      ability: base.spellcasting?.ability ?? 'int', dc: d.dc ?? base.spellcasting?.dc,
      attack: d.spellAttack ?? base.spellcasting?.attack,
      slots: d.slots ? slots : base.spellcasting?.slots ?? {},
      spells: d.spells ? spells : base.spellcasting?.spells ?? {},
    };
  }
  return initWallet(member, stats);
}
