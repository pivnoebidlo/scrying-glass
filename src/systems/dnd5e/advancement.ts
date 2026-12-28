import { advancementRecord as record, numberIn, type AdvancementField, type AdvancementObject, type AdvancementValue } from '../../shared/advancement';
import type { Loc } from '../../shared/syspack';
import { format, type Params } from '../../shared/i18n/core';
import { ABILITIES, SKILL_ABILITY, dict, type Ability } from './stats';
import { en, ru } from './i18n';

type Message = keyof typeof en;
const words = (lang: string, key: Message, params?: Params) => lang === 'ru' ? format('ru', ru[key], params) : format('en', en[key], params);
const title = (key: Message): Loc => ({ en: words('en', key), ru: words('ru', key) });
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.length <= limit;
const ability = (value: unknown): value is Ability => ABILITIES.includes(value as Ability);
const scalar = (key: string, label: Loc, min: number, max: number, optional = false): AdvancementField => ({
  key, title: label, optional, normalize: (value) => numberIn(value, min, max) ? value : undefined,
});

function classList(value: unknown): AdvancementValue | undefined {
  if (!Array.isArray(value) || !value.length || value.length > 20) return undefined;
  const classes: AdvancementObject[] = [];
  for (const item of value) {
    if (!record(item) || !text(item['name'], 200) || !numberIn(item['level'], 1, 20)) return undefined;
    const subclass = item['subclass'];
    if (subclass !== undefined && !text(subclass, 200)) return undefined;
    classes.push({ name: item['name'], level: item['level'], ...(subclass ? { subclass } : {}) });
  }
  return classes;
}

function attackList(value: unknown): AdvancementValue | undefined {
  if (!Array.isArray(value) || value.length > 100) return undefined;
  const attacks: AdvancementObject[] = [];
  for (const item of value) {
    if (!record(item) || !text(item['name'], 200) || !text(item['bonus'], 200) || !text(item['damage'], 2000)) return undefined;
    const notes = item['notes'];
    if (notes !== undefined && !text(notes, 2000)) return undefined;
    attacks.push({ name: item['name'], bonus: item['bonus'], damage: item['damage'], ...(notes ? { notes } : {}) });
  }
  return attacks;
}

function casting(value: unknown): AdvancementValue | undefined {
  if (!record(value) || !ability(value['ability']) || !record(value['slots']) || !record(value['spells'])) return undefined;
  const slots: AdvancementObject = {};
  const spells: AdvancementObject = {};
  for (const [level, count] of Object.entries(value['slots'])) {
    if (!/^[1-9]$/.test(level) || !numberIn(count, 0, 9)) return undefined;
    slots[level] = count;
  }
  for (const [level, names] of Object.entries(value['spells'])) {
    if (!/^[0-9]$/.test(level) || !text(names, 8000)) return undefined;
    spells[level] = names;
  }
  const dc = value['dc'];
  const attack = value['attack'];
  if (dc !== undefined && !numberIn(dc, -999, 999)) return undefined;
  if (attack !== undefined && !numberIn(attack, -999, 999)) return undefined;
  return { ability: value['ability'], ...(dc === undefined ? {} : { dc }), ...(attack === undefined ? {} : { attack }), slots, spells };
}

function showCasting(value: AdvancementValue, lang: string, other: AdvancementValue): string {
  if (!record(value)) return '—';
  const slots = record(value['slots']) ? value['slots'] : {};
  const spells = record(value['spells']) ? value['spells'] : {};
  const previous = record(other) ? other : {};
  const previousSlots = record(previous['slots']) ? previous['slots'] : {};
  const previousSpells = record(previous['spells']) ? previous['spells'] : {};
  const levels = Object.keys({ ...slots, ...spells }).sort().filter((level) =>
    slots[level] !== previousSlots[level] || spells[level] !== previousSpells[level]);
  const lines = [
    ability(value['ability']) && value['ability'] !== previous['ability'] ? dict(lang).abilities[value['ability']] : '',
    typeof value['dc'] === 'number' && value['dc'] !== previous['dc'] ? `${words(lang, 'dnd.ce.dc')} ${value['dc']}` : '',
    typeof value['attack'] === 'number' && value['attack'] !== previous['attack'] ? `${words(lang, 'dnd.ce.atk')} ${value['attack']}` : '',
    ...levels.map((level) => {
      const count = slots[level];
      const names = spells[level];
      const name = level === '0' ? words(lang, 'dnd.cantrips') : words(lang, 'dnd.levelN', { n: level });
      return [name, typeof count === 'number' ? `${words(lang, 'dnd.ce.slots')} ${count}` : '', typeof names === 'string' ? names : ''].filter(Boolean).join(' · ');
    }),
  ];
  return lines.filter(Boolean).join('\n') || '—';
}

export const characterAdvancement: AdvancementField[] = [
  { key: 'classes', title: title('dnd.ce.classes'), normalize: classList },
  scalar('hpMax', title('dnd.ce.maxHp'), 0, 9999),
  scalar('ac', title('dnd.ac'), 0, 999),
  scalar('speed', title('dnd.ce.speedFt'), 0, 9999),
  scalar('initiative', title('dnd.initiative'), -999, 999, true),
  scalar('pb', title('dnd.pbFull'), 0, 999, true),
  { key: 'hitDie', title: title('dnd.hitDie'), optional: true, normalize: (value) => text(value, 80) ? value : undefined },
  ...ABILITIES.map((key) => scalar(`abilities.${key}`, title(`dnd.ability.${key}`), 0, 99)),
  {
    key: 'saves', title: title('dnd.ce.abilitiesSaves'),
    normalize: (value) => Array.isArray(value) && value.length <= ABILITIES.length && value.every(ability) ? ABILITIES.filter((a) => value.includes(a)) : undefined,
    display: (value, lang) => Array.isArray(value) ? value.filter(ability).map((a) => dict(lang).abilities[a]).join(', ') || '—' : '—',
  },
  ...Object.keys(SKILL_ABILITY).map((key) => ({
    ...scalar(`skills.${key}`, { en: dict('en').skills[key] ?? key, ru: dict('ru').skills[key] ?? key }, 1, 2, true),
    display: (value: AdvancementValue, lang: string) =>
      words(lang, value === 1 ? 'dnd.proficiency' : value === 2 ? 'dnd.ce.expertiseHint' : 'dnd.ce.noProf'),
  })),
  { key: 'attacks', title: title('dnd.attacks'), normalize: attackList },
  { key: 'spellcasting', title: title('dnd.spells'), optional: true, normalize: casting, display: showCasting },
  ...(['features', 'traits', 'proficiencies', 'attacks'] as const).map((key) => ({
    key: `text.${key}`, title: title(`dnd.text.${key}`), optional: true,
    normalize: (value: unknown) => text(value, 8000) ? value : undefined,
  })),
];
