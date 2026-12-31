import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { usesRoomConditions, type RoomView, lssConditions, type RoomMember, type HealthResult, type CombatCommand } from '../shared/lssRoom';
import type { Combatant, InitiativeState } from '../modules/initiative/types';
import { afterDamage } from '../modules/initiative/health';
import { api } from './lssProtocol';

// A second miniature of the same sheet must never be treated as another independent remote HP pool.
export function healthTargets(list: Combatant[], resolve: (c: Combatant) => string | undefined) {
  const members = new Map<string, string | null>();
  for (const c of list) {
    if (c.side !== 'party' || c.card?.scope !== 'vault') continue;
    const id = resolve(c);
    if (id) members.set(id, members.has(id) ? null : c.id);
  }
  const targets: Record<string, string> = {};
  for (const [member, key] of members) if (key) targets[key] = member;
  return targets;
}

export function syncHealth(state: InitiativeState, targets: Record<string, string>, members: RoomMember[]) {
  let changed = false;
  const combatants = state.combatants.map(c => {
    const id = targets[c.id];
    const m = id && members.find(m => m.id === id);
    if (!m || m.freshness !== 'current' || m.current == null || m.max == null) return c;
    let deathSaves = c.deathSaves;
    const last = deathSaves?.lss;
    if (m.current !== 0) deathSaves = undefined;
    else if (m.deathSaves && (last?.id !== m.id || last.success !== m.deathSaves.success || last.failure !== m.deathSaves.failure)) {
      deathSaves = { ...m.deathSaves, lss: { ...m.deathSaves, id: m.id } };
    } else if (last && last.id !== m.id) deathSaves = undefined;
    if (m.current === c.hp && m.max === c.maxHp && c.tempHp === undefined && deathSaves === c.deathSaves) return c;
    changed = true;
    return { ...c, hp: m.current, maxHp: m.max, tempHp: undefined, deathSaves };
  });
  return changed ? { ...state, combatants } : state;
}

export function conditionTargets(room: RoomView, links: Record<string, string>) {
  return Object.fromEntries(Object.entries(links).filter(([, id]) => usesRoomConditions(room, id)));
}

export function combatRoomTargets(room: RoomView, links: Record<string, string>) {
  const active = conditionTargets(room, links);
  return { targets: room.write ? active : {}, conditionTargets: active };
}

// Build a temporary list for the player strip without changing combatants or saved encounters.
export function displayConditionLabels(
  list: Combatant[], targets: Record<string, string>, members: RoomMember[],
  project?: (member: RoomMember) => string[],
): Record<string, string[]> {
  const labels: Record<string, string[]> = {};
  if (!project) return labels;
  for (const c of list) {
    const id = targets[c.id];
    if (!id || c.hidden) continue;
    const member = members.find(m => m.id === id);
    // An empty remote list also overrides any dormant local conditions.
    labels[c.id] = member?.freshness === 'current' ? project(member) : [];
  }
  return labels;
}

export type ConfirmedDamage = (before: RoomMember, after: RoomMember, damage: number) => void;

export function roomDamage(s: InitiativeState, id: string, before: RoomMember, after: RoomMember, damage: number) {
  if (before.current != null && before.current > 0 && after.current === before.current && after.id === before.id &&
      before.max === after.max && (before.temp ?? 0) - (after.temp ?? 0) === damage) {
    const row = s.combatants.find(c => c.id === id);
    if (!row?.focus || row.focus.remote?.id !== after.id) return s;
    const focus = { ...row.focus, checks: [...row.focus.checks, damage] };
    return { ...s, combatants: s.combatants.map(c => c === row ? { ...row, focus } : c) };
  }
  const prior = before.current;
  const max = before.max;
  if (before.id !== after.id || prior == null || !max || max !== after.max || after.current !== 0 ||
      (prior > 0 && damage < prior + (before.temp ?? 0)) || (after.temp ?? 0) !== Math.max(0, (before.temp ?? 0) - damage)) return s;
  const row = s.combatants.find(c => c.id === id);
  if (!row || row.maxHp !== max) return s;
  const counted = (after.deathSaves?.failure ?? 0) > (before.deathSaves?.failure ?? 0);
  const next = afterDamage(row, { current: prior, max, temp: before.temp ?? 0 }, damage, counted);
  return row === next ? s : { ...s, combatants: s.combatants.map(c => c === row ? next : c) };
}

interface HealthRequest {
  onDamage?: ConfirmedDamage;
  room: string;
  member: string;
  amount: CombatCommand;
  signal: AbortSignal;
  token: (rejected?: string) => Promise<string>;
  current: () => RoomMember | undefined;
  beforeSend?: () => boolean;
}

export function allowedHealth(m: RoomMember | undefined, amount: number) {
  return !!(m?.freshness === 'current' && m.current != null && m.max != null && Number.isSafeInteger(amount) &&
    amount !== 0 && (amount > 0 ? m.heal : m.damage));
}

// Rebuild the payload from the latest sheet. Never forward a renderer-supplied object verbatim.
export function combatAction(m: RoomMember | undefined, command: CombatCommand) {
  if (typeof command === 'number') {
    return allowedHealth(m, command)
      ? { type: command < 0 ? 'health.damage' : 'health.heal', amount: Math.abs(command) } : undefined;
  }
  if (!command || m?.freshness !== 'current' || !m.actions?.includes(command.type)) return;
  const { type } = command;
  switch (type) {
    case 'hp.current.reset':
      if (m.current != null && m.max != null) return { type };
      break;
    case 'hp.temp.set':
      if (Number.isSafeInteger(command.amount) && command.amount >= 0) return { type, amount: command.amount };
      break;
    case 'condition.add':
    case 'condition.remove': {
      const { condition } = command;
      if (!lssConditions.includes(condition) || !m.details?.conditions) return;
      const active = m.details.conditions.find(c => c.id === condition);
      if (type === 'condition.add' ? !active : active && !active.locked) return { type, condition };
      break;
    }
    case 'exhaustion.adjust': {
      const level = m.details?.exhaustion;
      const { delta } = command;
      if (level != null && (delta === 1 || delta === -1) && level + delta >= 0 && level + delta <= 6) return { type, delta };
      break;
    }
    case 'spell.charge.spend': {
      const { spellId } = command;
      if (typeof spellId !== 'string' || !spellId.trim() || spellId.length > 128) return;
      const charge = m.details?.charges?.find(row => row.id === spellId);
      if (charge && charge.current >= 1) return { type, spellId };
      break;
    }
    case 'resource.current.reset':
    case 'resource.current.adjust': {
      const { resourceId } = command;
      if (typeof resourceId !== 'string' || !resourceId.trim() || resourceId.length > 128) return;
      const row = m.details?.resources.find(r => r.id === resourceId);
      if (!row) return;
      if (type === 'resource.current.reset') return row.max != null ? { type, resourceId } : undefined;
      if (command.delta === 1 || command.delta === -1) return { type, resourceId, delta: command.delta };
    }
  }
}

// Only the first request can mutate the sheet. A lost POST response is reconciled by requestId.
export async function sendHealth({ room, member, amount, signal, token, current, beforeSend, onDamage }: HealthRequest): Promise<HealthResult> {
  const requestId = randomUUID();
  const url = api + '/character-api/v1/rooms/' + encodeURIComponent(room) + '/characters/' + encodeURIComponent(member) + '/commands';
  const end = Date.now() + 100000;
  let sent = false;
  let before: RoomMember | undefined;
  let access = await token();
  let renewed = false;
  let interval = 450;
  while (!signal.aborted && Date.now() < end) {
    const post = !sent;
    if (post) before = current();
    const action = post ? combatAction(before, amount) : undefined;
    if (post && (!action || (beforeSend && !beforeSend()))) return 'unavailable';
    sent = true;
    try {
      const response = await fetch(post ? url : url + '/' + requestId, {
        method: post ? 'POST' : 'GET', redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(9000)]),
        headers: { Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
        body: post ? JSON.stringify({ requestId, action }) : undefined,
      });
      if (response.status === 401 && !renewed) {
        renewed = true;
        access = await token(access);
        continue;
      }
      if (response.status === 429) return post ? 'limited' : 'unknown';
      if (response.status >= 400 && response.status < 500) return post ? 'rejected' : 'unknown';
      if (response.ok) {
        const receipt = await response.json();
        if (receipt.requestId !== requestId || receipt.characterId !== member) return 'unknown';
        if (receipt.phase === 'rejected') return receipt.code === 'unavailable' ? 'unavailable' : 'rejected';
        if (receipt.phase === 'unchanged') {
          // A hit at zero with no temporary HP can leave the external HP pool unchanged.
          if (before?.current === 0 && !before.temp && typeof amount === 'number' && amount < 0 &&
              !receipt.reason && current() === before) onDamage?.(before, before, -amount);
          return 'unchanged';
        }
        if (receipt.phase === 'saved') {
          // A receipt can arrive on either side of the SSE snapshot. Never subtract from the snapshot.
          const version = Date.parse(receipt.serverVersion);
          for (let i = 0; i < 50 && !signal.aborted; i++) {
            const m = current();
            if (m?.freshness === 'current' && Date.parse(m.version ?? '') >= version) {
              // A newer snapshot may already include another hit or a heal. Do not infer overflow from it.
              if (before && typeof amount === 'number' && amount < 0 && Date.parse(m.version ?? '') === version)
                onDamage?.(before, m, -amount);
              return 'saved';
            }
            await sleep(200, undefined, { signal });
          }
          return 'delayed';
        }
      }
    } catch {
      if (signal.aborted) return 'unknown';
    }
    await sleep(interval, undefined, { signal }).catch(() => {});
    interval = Math.min(3000, interval * 1.5);
  }
  return 'unknown';
}
