import { lssConditions, type RoomMember, type RoomView, type HealthResult } from '../../shared/lssRoom';
import { initWallet } from './wallet';
import { blankCharacter, characterInitiative, type Dnd5eCharacter } from './character';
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
  if (member.freshness !== 'current') return base;
  if (!d) return { ...base, ac: member.ac ?? base.ac, hpMax: member.max ?? base.hpMax };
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

export function sheetResourceId(id?: string) {
  return id?.trim() && id.length <= 128 ? id : undefined;
}

// Only describe actions actually offered by the GM sheet. A room grant alone
// says nothing about a particular character or a locked condition.
export function sheetAccess(room: RoomView | undefined, member: RoomMember | undefined, paused = false) {
  const live = !paused && room?.status === 'live' && member?.freshness === 'current' ? member : undefined;
  const waiting = !paused && (!room || (room.status !== 'idle' &&
    (room.status !== 'live' || (!!member && member.freshness !== 'current'))));
  const writable = !!(room?.write && live);
  const actions = writable ? live?.actions ?? [] : [];
  const details = live?.details;
  const conditions = details?.conditions;
  const hp = writable && live?.current != null && live.max != null;
  const commands = {
    damage: hp && !!live?.damage,
    heal: hp && !!live?.heal,
    temp: actions.includes('hp.temp.set'),
    add: actions.includes('condition.add') && !!conditions && conditions.length < lssConditions.length,
    remove: actions.includes('condition.remove') && !!conditions?.some(c => !c.locked),
    exhaustion: actions.includes('exhaustion.adjust') && details?.exhaustion != null,
    charge: actions.includes('spell.charge.spend') && !!details?.charges?.some(r => r.current >= 1),
    adjust: actions.includes('resource.current.adjust') && !!details?.resources.some(r => sheetResourceId(r.id)),
    reset: actions.includes('resource.current.reset') && !!details?.resources.some(r => sheetResourceId(r.id) && r.max != null),
  };
  const allowed = (Object.keys(commands) as (keyof typeof commands)[]).filter(key => commands[key]);
  return { live, waiting, writable, commands, allowed, busy: !!(live && room?.pending?.includes(live.id)) };
}

// Compare only values actually supplied by the room. A local fallback or
// a calculated bonus is not an authoritative value from the remote sheet.
export function sheetComparison(base: Dnd5eCharacter, member: RoomMember) {
  const d = member.details;
  return [
    ...ABILITIES.map(key => ({ key, local: base.abilities[key], remote: d?.scores[key] })),
    { key: 'ac' as const, local: base.ac, remote: member.ac },
    { key: 'hpMax' as const, local: base.hpMax, remote: member.max },
    { key: 'speed' as const, local: base.speed, remote: d?.speed },
    { key: 'initiative' as const, local: characterInitiative(base), remote: d?.initiative },
  ].filter(row => row.remote != null);
}

// A condition-only link allows inspection while the row's HP remains local.
// Commands always require the unique writable combat target checked by main.
export function trackerPanel(room: RoomView | undefined, row: string) {
  const target = room?.targets?.[row];
  const id = target ?? room?.conditionTargets?.[row];
  if (!id || !room) return;
  const member = room.members.find(m => m.id === id);
  if (!member) return;
  const { live, commands, writable, allowed } = sheetAccess(room, member);
  const write = !!target && writable;
  return {
    current: !!live,
    allowed: write ? allowed : [],
    member: {
      ...member,
      damage: write && commands.damage,
      heal: write && commands.heal,
      actions: write ? member.actions : [],
      details: member.details && { ...member.details,
        resources: member.details.resources.map(r => ({ ...r, id: sheetResourceId(r.id) })),
      },
    },
  };
}

// A cold window is not a permission grant. Only expose the intent to adjust
// HP; main waits for LSS to authorize the direction before it can send.
export function coldSheet(room: RoomView | undefined, member: RoomMember | undefined) {
  if (room?.autoSheet !== 'smart' || room.status !== 'live' || !room.write || !member ||
      !room.onDemand?.includes(member.id) || member.damage || member.heal) return false;
  const page = room.sheetWindows?.find(p => p.id === member.id);
  return !page || ['queued', 'loading', 'starting'].includes(page.phase);
}
