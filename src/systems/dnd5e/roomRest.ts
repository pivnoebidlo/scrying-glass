import { t } from '../../shared/i18n';
import type { CombatCommand, HealthResult, RoomMember } from '../../shared/lssRoom';
import { restExpectation } from './roomRules';
import type { RestRequest } from '../../shared/rest';
import { restHealing } from './rest';
import { mod } from './stats';

export type RestStep = { label: string; command?: CombatCommand };
export type RestLine = { label: string; status: HealthResult | 'manual' | 'local' | 'skipped' };
export type Choices = { resources: string[]; exhaustion: boolean };

export function roomRest(member: RoomMember, system: string, kind: RestRequest['kind'], rolls: number[], choices: Choices, total?: RestRequest['total']) {
  const d = member.details;
  if (member.freshness !== 'current' || !d || member.current == null || member.max == null) return;
  const long = kind === 'long';
  const modern = system === 'dnd5e-2024';
  const score = d.scores['con'];
  const con = d.modifiers?.['con'] ?? (score != null ? mod(score) : undefined);
  const knownDie = !d.hitDice?.multi && /^(?:1)?[dдк](6|8|10|12)$/i.exec(d.hitDie ?? '');
  const sides = knownDie ? Number(knownDie[1]) : 12;
  const left = d.hitDice?.current ?? member.level ?? 0;
  const blocked = member.current === 0 && (long || modern);
  const gain = restHealing(kind, rolls, total, left, sides, con, modern);
  const valid = !!gain;
  const hp = { current: member.current, max: member.max, temp: member.temp ?? 0 };
  const heal = Math.max(0, Math.min(hp.max - hp.current, long ? hp.max : gain?.healing ?? 0));
  const steps: RestStep[] = [];
  const can = (type: string) => member.actions?.includes(type);
  if (heal) steps.push({
    label: t('dnd.sh.hp') + ' +' + heal,
    command: long && can('hp.current.reset') ? { type: 'hp.current.reset' } : member.heal ? heal : undefined,
  });
  if (long && hp.temp) steps.push({ label: t('dnd.room.temp') + ' → 0',
    command: can('hp.temp.set') ? { type: 'hp.temp.set', amount: 0 } : undefined });
  if (long && d.exhaustion && choices.exhaustion) steps.push({ label: t('dnd.cond.exhaustion') + ' −1',
    command: can('exhaustion.adjust') ? { type: 'exhaustion.adjust', delta: -1 } : undefined });
  // Counters can also represent supplies. Only reset those explicitly chosen by the GM.
  const resources = d.resources.filter(r => r.max != null && r.current < r.max);
  resources.forEach((r, i) => {
    if (!choices.resources.includes(String(i))) return;
    steps.push({ label: r.name + ' → ' + r.max, command: r.id && can('resource.current.reset')
      ? { type: 'resource.current.reset', resourceId: r.id } : undefined });
  });
  if (gain?.dice || (total && gain?.healing)) steps.push({ label: t('dnd.rest.dice') + (gain?.dice ? ' −' + gain.dice : '') });
  if (long && (!d.hitDice || left < d.hitDice.max)) {
    const n = d.hitDice && Math.min(d.hitDice.max - left, modern ? d.hitDice.max : Math.max(1, Math.floor(d.hitDice.max / 2)));
    steps.push({ label: t('dnd.rest.dice') + (n ? ' +' + n : '') });
  }
  if (long && d.slots?.some(s => !s.pact)) steps.push({ label: t('dnd.rest.slots') });
  if (d.slots?.some(s => s.pact)) steps.push({ label: t('dnd.room.pact') });
  return { member, hp, resources, steps, blocked, valid, heal, left, sides, con };
}

// A lost receipt may mean a successful mutation. Never replay it or continue the batch blindly.
export async function runRoomRest(plan: NonNullable<ReturnType<typeof roomRest>>,
  send: (action: CombatCommand, expected: string) => Promise<HealthResult>): Promise<RestLine[]> {
  const lines: RestLine[] = [];
  let stop = plan.blocked || !plan.valid;
  for (const { label, command } of plan.steps) {
    if (command === undefined || stop) {
      lines.push({ label, status: command === undefined ? 'manual' : 'skipped' });
      continue;
    }
    let status: HealthResult;
    try { status = await send(command, restExpectation(plan.member, command)); }
    catch { status = 'unknown'; }
    lines.push({ label, status });
    stop = status !== 'saved' && status !== 'unchanged';
  }
  return lines;
}
