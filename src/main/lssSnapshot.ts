import { lssConditions, type RoomDetails } from '../shared/lssRoom';

type Fields = Record<string, unknown>;
const fields = (x: unknown): Fields => x && typeof x === 'object' && !Array.isArray(x) ? x as Fields : {};
const text = (x: unknown) => typeof x === 'string' ? x.trim().slice(0, 512) : undefined;
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : undefined;
const bonus = (x: unknown) => typeof x === 'string' && /^[+-]?\d+$/.test(x.trim()) ? Number(x) : num(x);
const entries = (x: unknown) => Array.isArray(x) ? x.slice(0, 1000).map(fields) : undefined;
function values(input: unknown, key?: string) {
  const result: Record<string, number> = {};
  for (const [id, row] of Object.entries(fields(input))) {
    const n = num(key ? fields(row)[key] : row);
    if (n !== undefined && /^[a-z]+$/.test(id)) result[id] = n;
  }
  return result;
}

// Only the fields used by the GM's sheet go over IPC. Never send the raw catalog or avatar.
export function readDetails(raw: unknown): RoomDetails {
  const s = fields(raw);
  const skills: RoomDetails['skills'] = {};
  for (const skill of entries(s['skills']) ?? []) {
    const id = text(skill['id'])?.replaceAll(' ', '-');
    const modifier = num(skill['modifier']);
    const prof = skill['isProf'];
    if (id && /^[a-z-]+$/.test(id) && modifier !== undefined)
      skills[id] = { modifier, proficiency: typeof prof === 'boolean' ? Number(prof) : num(prof) };
  }
  const attacks = entries(s['attacks'])?.flatMap(a => {
    const name = text(a['name']);
    const n = bonus(a['attackBonus']);
    return name ? [{ name, bonus: n === undefined ? text(a['attackBonus']) ?? '' : (n >= 0 ? '+' : '') + n,
      damage: text(a['damage']) ?? '', notes: text(a['damageType']) }] : [];
  });
  const spells = entries(s['preparedSpells'])?.flatMap(a => {
    const name = text(a['name']);
    const level = num(a['level']);
    return name && level !== undefined && Number.isInteger(level) && level >= 0 && level <= 9 ? [{ name, level }] : [];
  });
  const spell = fields(s['spellcasting']);
  const slots = ['spellSlots', 'spellPactSlots'].flatMap((key, index) =>
    (entries(s[key]) ?? []).slice(0, 9).flatMap((row, i) => {
      const amount = num(row['amount']);
      const level = num(row['level']) ?? i + 1;
      if (!amount || !Number.isInteger(amount) || amount < 0 || amount > 100 || !Number.isInteger(level) || level < 1 || level > 9) return [];
      return [{ level, amount, filled: num(row['filled']), pact: index === 1 }];
    }));
  // Sheet exports key resources by ID. Keep the explicit row ID for commands.
  const rawResources = s['resources'];
  const resourceRows = entries(rawResources) ?? Object.values(fields(rawResources)).slice(0, 1000).map(fields);
  const resources = resourceRows.flatMap(row => {
    const name = text(row['name']);
    const current = num(row['current']);
    return name && current !== undefined ? [{ id: typeof row['id'] === 'string' ? row['id'] : undefined, name, current, max: num(row['max']) }] : [];
  });
  // A spell card's charges are distinct from generic resources and spell slots.
  const charges = entries(fields(s['catalog'])['spells'])?.flatMap(row => {
    const id = row['id'];
    const name = text(row['name']);
    const charge = fields(row['charge']);
    const current = num(charge['current']);
    const max = num(charge['max']);
    if (typeof id !== 'string' || !id.trim() || id.length > 128 || !name ||
        current == null || max == null || current < 0 || current > max) return [];
    return [{ id, name, current, max }];
  });
  const dice = fields(s['hitDice']);
  const remaining = num(dice['current']);
  const total = num(dice['max']);
  const hitDice = remaining != null && total != null && Number.isSafeInteger(remaining) && Number.isSafeInteger(total) &&
    remaining >= 0 && total > 0 && remaining <= total
    ? { current: remaining, max: total, multi: Object.keys(fields(dice['multi'])).length > 0 } : undefined;
  const statuses = entries(s['statuses']);
  const conditions = statuses && lssConditions.flatMap(id => {
    const status = statuses.find(row => row['kind'] === 'condition' && row['id'] === id);
    return status ? [{ id, locked: status['locked'] === true }] : [];
  });
  return {
    conditions, exhaustion: num(s['exhaustion']),
    race: text(s['race']), className: text(s['class']), xp: num(s['experience']),
    inspiration: typeof s['inspiration'] === 'boolean' ? s['inspiration'] : undefined,
    speed: num(s['speed']), initiative: num(s['initiative']), hitDie: text(dice['die']), hitDice,
    modifiers: values(s['attributes'], 'modifier'),
    scores: values(s['attributes'], 'score'), saves: values(s['saves'], 'modifier'), passives: values(s['passives'], 'value'),
    skills, attacks, spells, charges, slots: Array.isArray(s['spellSlots']) || Array.isArray(s['spellPactSlots']) ? slots : undefined,
    dc: num(spell['saveDC']), spellAttack: bonus(spell['attackBonus']), resources, coins: values(s['coins']),
  };
}
