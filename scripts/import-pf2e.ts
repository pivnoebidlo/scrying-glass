// Pathfinder 2e data of the system: content/pf2e-core/ from the data of the pf2e system for Foundry VTT
// (github.com/foundryvtt/pf2e; code Apache 2.0, each entry names its license — only ORC ones are taken).
// Creature stat blocks, hazards, class features and compendium entries of the supported remastered books.
// The Russian translation — of the Foundry module «Русский перевод Pathfinder 2e и Starfinder 2e» by Доктор#0353
// (gitlab.com/gnuraco/pf2r; OGL 1.0a and Paizo's Community Use Policy), used with the author's permission: its files
// by compendium (Babele), entries by the English name, creatures' abilities by item id; the same text conversion.
// Run: npm run import-pf2e (needs git and the internet), or npm run import-pf2e -- --cached to reuse the checkout and translations.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import type { Feature, Pf2eStats, Spellcasting, Strike } from '../src/systems/pathbuilder/stats.ts';
import { pf2eFields } from '../src/shared/oldcards.ts';

const REPO = 'https://github.com/foundryvtt/pf2e.git';
const BRANCH = 'v14-dev';
const CACHE = path.resolve(import.meta.dirname, '../node_modules/.cache/pf2e');
const OUT = path.resolve(import.meta.dirname, '../content/pf2e-core');
const CREATURE_PACKS = ['pathfinder-monster-core', 'pathfinder-monster-core-2', 'pathfinder-npc-core', 'howl-of-the-wild-bestiary'];
const CORE_BOOKS: Record<string, number> = {
  'Pathfinder Player Core': 2023,
  'Pathfinder Player Core 2': 2024,
  'Pathfinder Monster Core': 2024,
  'Pathfinder GM Core': 2023,
};
const BOOKS = {
  ...CORE_BOOKS,
  'Pathfinder Monster Core 2': 2025,
  'Pathfinder NPC Core': 2025,
  'Pathfinder Howl of the Wild': 2024,
};
const RU = 'https://gitlab.com/gnuraco/pf2r/-/raw/master/data/community/pf2e';
const RU_CACHE = path.resolve(import.meta.dirname, '../node_modules/.cache/pf2r');
const cached = process.argv.includes('--cached');
// Our pack → the file of the translation.
const RU_FILES: Record<string, string> = {
  ...Object.fromEntries(CREATURE_PACKS.map((pack) => [pack, pack])),
  conditions: 'conditionitems', spells: 'spells-srd', actions: 'actionspf2e',
  'bestiary-ability-glossary-srd': 'bestiary-ability-glossary-srd', equipment: 'equipment-srd', feats: 'feats-srd', ancestries: 'ancestries',
  heritages: 'heritages', backgrounds: 'backgrounds', classes: 'classes', hazards: 'hazards', 'class-features': 'classfeatures',
};
const PACKS = Object.keys(RU_FILES);
const TRANSLATOR = 'Доктор#0353';
const TRANSLATION_URL = 'https://gitlab.com/gnuraco/pf2r';

// ---------- The data ----------
function fetchData() {
  if (cached) return execFileSync('git', ['-C', CACHE, 'rev-parse', 'HEAD']).toString().trim();
  if (!fs.existsSync(path.join(CACHE, '.git'))) {
    fs.mkdirSync(path.dirname(CACHE), { recursive: true });
    execFileSync('git', ['clone', '--depth', '1', '--filter=blob:none', '--sparse', '--branch', BRANCH, REPO, CACHE], { stdio: 'inherit' });
  } else {
    execFileSync('git', ['-C', CACHE, 'pull', '--depth', '1'], { stdio: 'inherit' });
  }
  execFileSync('git', ['-C', CACHE, 'sparse-checkout', 'set', ...PACKS.map((p) => `packs/pf2e/${p}`), 'static/lang'], { stdio: 'inherit' });
  return execFileSync('git', ['-C', CACHE, 'rev-parse', 'HEAD']).toString().trim();
}

// The translation of each pack (fresh from GitLab, else the cached copy).
type RuItem = { name?: string; description?: string };
type Ru = RuItem & { items?: (RuItem & { id: string })[] | Record<string, RuItem>; [k: string]: unknown };
function readRu(file: string, remote: string) {
  fs.mkdirSync(RU_CACHE, { recursive: true });
  const to = path.join(RU_CACHE, file);
  if (!cached) {
    try {
      const fresh = execFileSync('curl', ['-sSfL', `${RU}/${remote}`], { maxBuffer: 32 * 1024 * 1024 });
      const json = JSON.parse(fresh.toString());
      fs.writeFileSync(to, fresh);
      return json;
    } catch (error) {
      if (!fs.existsSync(to)) throw error;
      console.warn(`Using the cached translation for ${file}`);
    }
  }
  return JSON.parse(fs.readFileSync(to, 'utf8'));
}

function fetchRu(): Record<string, Record<string, Ru>> {
  return Object.fromEntries(Object.entries(RU_FILES).map(([ours, file]) => [
    ours, readRu(`${file}.json`, `packs/pf2e.${file}.json`).entries as Record<string, Ru>,
  ]));
}

type Doc = { _id: string; name: string; type: string; system: any; items?: Doc[]; file?: string };
function pack(name: string): Doc[] {
  const out: Doc[] = [];
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (f.isDirectory()) walk(path.join(dir, f.name));
      else if (f.name.endsWith('.json') && !f.name.startsWith('_')) {
        const j = JSON.parse(fs.readFileSync(path.join(dir, f.name), 'utf8'));
        if (j && typeof j === 'object' && j.system) out.push({ ...j, file: path.relative(CACHE, path.join(dir, f.name)).split(path.sep).join('/') });
      }
    }
  };
  walk(path.join(CACHE, 'packs/pf2e', name));
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
const pub = (d: Doc) => d.system.publication ?? d.system.details?.publication ?? {};
const open = (d: Doc) => pub(d).license === 'ORC' && Object.hasOwn(BOOKS, pub(d).title);

// ---------- Text: Foundry's HTML and enrichers → our Markdown ----------
let lang: unknown;
let ruTerms: unknown;
const names = new Map<string, string>(); // _id → name, for links without a label
// Names of the entries the book has: a link to them is a [[link]], to anything else — plain text.
const linked = new Set<string>();
// The same names by their lower case («off guard» → «Off-Guard»), for @Condition[off-guard].
const linkedLower = new Map<string, string>();

function lookup(dictionary: unknown, key: string): string | undefined {
  const value = key.split('.').reduce<unknown>((o, k) => o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined, dictionary);
  return typeof value === 'string' ? value : undefined;
}

const localize = (key: string) => lookup(ruTerms, key) ?? lookup(lang, key);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const keyOf = (s: string) => s.split(/[- ]+/).map(cap).join('');
const term = (key: string, fallback: string) => lookup(ruTerms, key) ?? fallback;
const trait = (key: string) => term(`PF2E.Trait${keyOf(key)}`, words(key));
const skill = (key: string) => term(`PF2E.Skill.${keyOf(key)}`, cap(words(key)));
const feet = (n: number) => `${n} ${ruTerms ? 'фт.' : 'feet'}`;
const GLYPHS: Record<string, string> = { 'action 1': '◆', 'action 2': '◆◆', 'action 3': '◆◆◆', '1': '◆', '2': '◆◆', '3': '◆◆◆', a: '◆', d: '◆◆', t: '◆◆◆', reaction: '⟲', r: '⟲', free: '◇', f: '◇' };
const SAVES: Record<string, string> = { fortitude: 'Fortitude', reflex: 'Reflex', will: 'Will', perception: 'Perception', flat: 'flat' };
const saveOrSkill = (kind: string) => SAVES[kind] ? term(`PF2E.Saves${cap(kind)}`, SAVES[kind]) : skill(kind);

// «6d12[electricity]», «(2d6+4)[fire],(1d6)[persistent,fire]» → «{6d12} electricity», «{2d6+4} fire plus {1d6} persistent fire».
function damage(spec: string): string {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of spec) {
    if (ch === '[' || ch === '(') depth++;
    if (ch === ']' || ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  return parts
    .map((p) => {
      const m = /^\(?([^[\]]+?)\)?\[([^\]]*)\]$/.exec(p.trim());
      if (!m) return p.trim();
      const formula = m[1]!.replace(/\s+/g, '');
      const kinds = m[2]!.split(',').filter((k) => k && k !== 'precision').join(' ');
      const dice = /^\d*d\d+([+-]\d+)?$|^\d+$/.test(formula) ? `{${formula}}` : formula;
      return [dice, kinds].filter(Boolean).join(' ');
    })
    .join(' plus ');
}

function enrich(s: string): string {
  return (
    s
      .replace(/@Localize\[([^\]]+)\]/g, (_a, key: string) => html(localize(key) ?? ''))
      .replace(/@UUID\[([^\]]+)\](?:\{([^}]*)\})?/g, (_a, ref: string, label?: string) => {
        const id = ref.split('.').pop()!;
        const name = names.get(id) ?? (/^[A-Z][A-Za-z' -]+$/.test(id) ? id : '');
        const text = label ?? name;
        if (!text) return '';
        return name && linked.has(name) ? (text === name ? `[[${name}]]` : `[[${name}|${text}]]`) : text;
      })
      .replace(/@Damage\[((?:[^[\]]|\[[^\]]*\])+)\](?:\{([^}]*)\})?/g, (_a, spec: string, label?: string) => label ?? damage(spec.split('|')[0]!))
      .replace(/@Check\[([^\]]+)\](?:\{([^}]*)\})?/g, (_a, spec: string, label?: string) => {
        if (label) return label;
        const [kind, ...opts] = spec.split('|');
        const o = Object.fromEntries(opts.map((x) => x.split(':') as [string, string]));
        const what = saveOrSkill(kind!);
        const dc = o['dc'] && /^\d+$/.test(o['dc']) ? `${ruTerms ? 'КС' : 'DC'} ${o['dc']} ` : '';
        return `${dc}${opts.includes('basic') ? (ruTerms ? 'базовый ' : 'basic ') : ''}${what}`;
      })
      .replace(/@Template\[([^\]]+)\](?:\{([^}]*)\})?/g, (_a, spec: string, label?: string) => {
        if (label) return label;
        const [kind, ...opts] = spec.split('|');
        const dist = opts.find((x) => x.startsWith('distance:'))?.slice(9);
        return dist ? `${dist}-foot ${kind}` : kind!;
      })
      .replace(/\[\[\/(?:r|gmr|br|pr)\s+([^\]#]+?)(?:\s*#[^\]]*)?\]\](?:\{([^}]*)\})?/g, (_a, formula: string, label?: string) =>
        label ? label.replace(/(\d+d\d+(?:[+-]\d+)?)/g, '{$1}') : `{${formula.trim()}}`,
      )
      .replace(/\[\[\/act\s+([\w-]+)[^\]]*\]\](?:\{([^}]*)\})?/g, (_a, act: string, label?: string) => label ?? act.split('-').map(cap).join(' '))
      // The translation's own enrichers: a condition — a link to it, a trait — its word.
      .replace(/@(Condition|Trait)\[([^\]]+)\](?:\{([^}]*)\})?/g, (_a, kind: string, ref: string, label?: string) => {
        const name = kind === 'Condition' ? linkedLower.get(ref.toLowerCase().replace(/-/g, ' ')) : undefined;
        const text = label ?? (name ?? ref);
        return name ? (text === name ? `[[${name}]]` : `[[${name}|${text}]]`) : text;
      })
      // Glyphs of actions — as in our stat block; a unit and a counteract check — their label (else the value).
      .replace(/@Glyph\[([^\]]+)\]/g, (_a, g: string) => GLYPHS[g.trim().toLowerCase()] ?? '')
      .replace(/@(Unit|Counteract)\[([^\]]+)\](?:\{([^}]*)\})?/g, (_a, _k: string, ref: string, label?: string) => label ?? ref.split('|').pop()!)
      .replace(/@Embed\[[^\]]*\]/g, '')
  );
}

const entities = (s: string) =>
  s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&ndash;/g, '–').replace(/&mdash;/g, '—');

function table(t: string): string {
  // A cell can't hold «|»: a link with a label becomes the link and the rest («[[Enfeebled]] 1»).
  const cell = (c: string) =>
    inline(c)
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_a, name: string, label: string) => (label.startsWith(name) ? `[[${name}]]${label.slice(name.length)}` : label))
      .replace(/\|/g, '/');
  const rows = [...t.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => cell(c[1]!)));
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r: string[]) => `| ${[...r, ...Array(width - r.length).fill('')].join(' | ')} |`;
  return [line(rows[0]!), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(line)].join('\n');
}

const inline = (s: string) =>
  entities(
    s
      .replace(/<br\s*\/?>/g, ' ')
      .replace(/<(strong|b)>([\s\S]*?)<\/\1>/g, '**$2**')
      .replace(/<(em|i)>([\s\S]*?)<\/\1>/g, '*$2*')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\s+/g, ' ')
    .trim();

function html(s: string): string {
  let t = enrich(s);
  t = t.replace(/<table[\s\S]*?<\/table>/g, (x) => `\n\n${table(x)}\n\n`);
  t = t.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/g, (_a, x: string) => `\n\n### ${inline(x)}\n\n`);
  t = t.replace(/<hr\s*\/?>/g, '\n\n---\n\n');
  t = t.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/g, (_a, x: string) => '\n\n' + [...x.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((li, i) => `${i + 1}. ${inline(li[1]!)}`).join('\n') + '\n\n');
  t = t.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/g, (_a, x: string) => '\n\n' + [...x.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((li) => `- ${inline(li[1]!)}`).join('\n') + '\n\n');
  t = t.replace(/<p[^>]*>([\s\S]*?)<\/p>/g, (_a, x: string) => `\n\n${inline(x)}\n\n`);
  return t
    .split('\n')
    .map((l) => (/^(\||- |\d+\. |### |---)/.test(l) ? l : inline(l)))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------- Creatures ----------
const SIZE: Record<string, Pf2eStats['size']> = { tiny: 'tiny', sm: 'sm', med: 'med', lg: 'lg', huge: 'huge', grg: 'grg' };
const actionsOf = (i: Doc): Feature['actions'] => {
  const type = i.system.actionType?.value;
  if (type === 'reaction') return 'reaction';
  if (type === 'free') return 'free';
  if (type === 'action') return (i.system.actions?.value ?? 1) as 1 | 2 | 3;
  return null;
};
const words = (s: string) => s.replace(/-/g, ' ');
const sense = (x: { type: string; acuity?: string; range?: number }) =>
  [words(x.type), x.acuity && x.acuity !== 'precise' ? `(${x.acuity})` : '', x.range ? `${x.range} feet` : ''].filter(Boolean).join(' ');

function creature(d: Doc, packName: string) {
  const s = d.system;
  const items = d.items ?? [];
  const strikes: Strike[] = items
    .filter((i) => i.type === 'melee')
    .map((i) => ({
      name: i.name,
      ranged: (i.system.traits?.value ?? []).some((t: string) => /^range/.test(t)) || !!i.system.range,
      bonus: i.system.bonus?.value ?? 0,
      traits: (i.system.traits?.value ?? []).map(words),
      damage: Object.values(i.system.damageRolls ?? {})
        .map((r: any) => `{${String(r.damage).replace(/\s+/g, '')}} ${[r.category === 'persistent' ? 'persistent' : '', r.damageType].filter(Boolean).join(' ')}`)
        .join(' plus '),
      effects: (i.system.attackEffects?.value ?? []).map((e: string) => {
        const a = items.find((x) => x.system.slug === e);
        return a?.name ?? e.split('-').map(cap).join(' ');
      }),
    }));
  const feature = (i: Doc): Feature => ({ name: i.name, actions: actionsOf(i), traits: (i.system.traits?.value ?? []).map(words), text: html(i.system.description?.value ?? '') });
  const by = (cat: string) => items.filter((i) => i.type === 'action' && i.system.category === cat).map(feature);
  const spellcasting: Spellcasting[] = items
    .filter((i) => i.type === 'spellcastingEntry')
    .map((e) => {
      const spells = items.filter((i) => i.type === 'spell' && i.system.location?.value === e._id);
      const rankOf = (sp: Doc) => (sp.system.traits?.value?.includes('cantrip') ? 0 : (sp.system.location?.heightenedLevel ?? sp.system.level?.value ?? 1));
      const ranks = [...new Set(spells.map(rankOf))].sort((a, b) => b - a);
      return {
        name: e.name,
        dc: e.system.spelldc?.dc ?? 0,
        attack: e.system.spelldc?.value ? e.system.spelldc.value : null,
        ranks: ranks.map((r) => ({
          rank: r,
          ...(e.system.slots?.[`slot${r}`]?.max && e.system.prepared?.value !== 'innate' ? { slots: e.system.slots[`slot${r}`].max } : {}),
          spells: spells.filter((sp) => rankOf(sp) === r).map((sp) => sp.name),
        })),
      };
    });
  const stats: Pf2eStats = {
    level: s.details.level.value,
    rarity: s.traits.rarity ?? 'common',
    size: SIZE[s.traits.size?.value] ?? 'med',
    traits: traitsOf(d),
    perception: s.perception.mod,
    senses: (s.perception.senses ?? []).map(sense).concat(s.perception.details ? [inline(s.perception.details)] : []),
    languages: [...(s.details.languages?.value ?? []).map(cap), ...(s.details.languages?.details ? [inline(s.details.languages.details)] : [])],
    skills: Object.entries(s.skills ?? {}).map(([k, v]: [string, any]) => ({ name: skill(k), mod: v.base })).concat(
      items.filter((i) => i.type === 'lore').map((i) => ({ name: i.name, mod: i.system.mod?.value ?? 0 })),
    ),
    abilities: Object.fromEntries(Object.entries(s.abilities).map(([k, v]: [string, any]) => [k, v.mod])) as Pf2eStats['abilities'],
    items: items.filter((i) => ['weapon', 'armor', 'equipment', 'consumable', 'shield', 'backpack', 'treasure'].includes(i.type)).map((i) => i.name),
    ac: s.attributes.ac.value,
    saves: { fort: s.saves.fortitude.value, ref: s.saves.reflex.value, will: s.saves.will.value, ...(s.attributes.allSaves?.value ? { note: inline(s.attributes.allSaves.value) } : {}) },
    hp: s.attributes.hp.max,
    ...(s.attributes.hp.details ? { hpNote: inline(s.attributes.hp.details) } : {}),
    immunities: (s.attributes.immunities ?? []).map((x: any) => words(x.type)),
    weaknesses: (s.attributes.weaknesses ?? []).map((x: any) => `${words(x.type)} ${x.value}`),
    resistances: (s.attributes.resistances ?? []).map((x: any) => `${words(x.type)} ${x.value}${x.exceptions?.length ? ` (except ${x.exceptions.map(words).join(', ')})` : ''}`),
    speeds: [feet(s.attributes.speed.value), ...(s.attributes.speed.otherSpeeds ?? []).map((x: any) => `${trait(x.type)} ${feet(x.value)}`)],
    strikes,
    interaction: by('interaction'),
    defensive: by('defensive'),
    offensive: by('offensive'),
    spellcasting,
  };
  const core = packName === 'pathfinder-monster-core';
  const npc = packName === 'pathfinder-npc-core';
  const id = core ? d.system.slug ?? d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : `${packName}-${d._id}`;
  return {
    format: 1, id: `pf2e-${id}`, kind: npc ? 'npc' : 'monster', system: 'pf2e', lang: 'en', name: d.name,
    side: npc ? 'neutral' : 'enemy', portraits: [], tags: [], notes: '', stats,
    source: { title: pub(d).title, attribution: 'Paizo Inc., ORC License' },
  };
}

// ---------- Compendium entries ----------
const field = (v: unknown) => (typeof v === 'string' ? v.trim() : v);
function spell(d: Doc) {
  const s = d.system;
  const cantrip = (s.traits.value ?? []).includes('cantrip');
  const area = s.area ? `${s.area.value}-foot ${s.area.type}` : '';
  const defense = s.defense?.save
    ? `${s.defense.save.basic ? (ruTerms ? 'базовый ' : 'basic ') : ''}${saveOrSkill(s.defense.save.statistic)}`
    : s.defense?.passive?.statistic ?? '';
  const fields: Record<string, unknown> = {
    rank: cantrip ? 0 : s.level.value,
    traditions: (s.traits.traditions ?? []).map(trait),
    traits: traitsOf(d),
    cast: s.time.value,
    range: s.range?.value,
    area,
    targets: s.target?.value,
    defense,
    duration: [s.duration?.sustained ? (ruTerms ? 'поддерживаемое' : 'sustained') : '', s.duration?.value].filter(Boolean).join(', '),
  };
  if (s.traits.rarity && s.traits.rarity !== 'common') fields['rarity'] = trait(s.traits.rarity);
  return entry(d, 'pf2e-spell', fields);
}
const ABILITY: Record<string, string> = { str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha' };
const ability = (k: string) => term(`PF2E.Ability${cap(k)}`, ABILITY[k] ?? k);
const price = (p: Record<string, number> | undefined) =>
  (['pp', 'gp', 'sp', 'cp'] as const).filter((k) => p?.[k]).map((k) => `${p![k]} ${k}`).join(', ');
const bulk = (b: number | undefined) => (b === undefined ? '' : b === 0 ? '—' : b < 1 ? 'L' : String(b));
const traitsOf = (d: Doc): string[] => (d.system.traits?.value ?? []).map(trait);
function item(d: Doc) {
  const s = d.system;
  const dmg = s.damage?.die ? `${s.damage.dice ?? 1}${s.damage.die} ${s.damage.damageType ?? ''}`.trim() : s.damage?.formula ? `${s.damage.formula} ${s.damage.kind === 'healing' ? 'healing' : (s.damage.type ?? '')}`.trim() : '';
  return entry(d, 'pf2e-item', {
    level: s.level?.value ?? 0,
    kind: term(`TYPES.Item.${d.type}`, d.type === 'equipment' && s.usage?.value ? 'gear' : words(d.type)),
    category: s.category ? term(`PF2E.WeaponCategory${keyOf(s.category)}`, words(s.category)) : '',
    price: price(s.price?.value),
    bulk: bulk(s.bulk?.value),
    traits: traitsOf(d),
    damage: dmg,
    range: s.range ? feet(s.range) : '',
    ac: s.acBonus ? `+${s.acBonus}${s.dexCap !== undefined && s.dexCap !== null ? `, Dex cap +${s.dexCap}` : ''}${s.strength ? `, Str ${s.strength}` : ''}` : '',
    ...(s.traits?.rarity && s.traits.rarity !== 'common' ? { rarity: trait(s.traits.rarity) } : {}),
  });
}
function feat(d: Doc, type = 'pf2e-feat') {
  const s = d.system;
  return entry(d, type, {
    level: s.level?.value ?? 1,
    category: s.category ? term(`PF2E.Item.Feat.Category.${keyOf(s.category)}`, words(s.category)) : '',
    actions: actionsOf(d) === null ? '' : String(actionsOf(d)),
    traits: traitsOf(d),
    prerequisites: (s.prerequisites?.value ?? []).map((p: { value: string }) => p.value).join('; '),
    ...(s.traits?.rarity && s.traits.rarity !== 'common' ? { rarity: trait(s.traits.rarity) } : {}),
  });
}
const boosts = (b: Record<string, { value: string[] }> | undefined) =>
  Object.values(b ?? {}).map((x) => (x.value.length >= 6 ? term('PF2E.AbilityFree', 'free') : x.value.map(ability).join(ruTerms ? ' или ' : ' or '))).join(', ');

function entry(d: Doc, type: string, fields: Record<string, unknown>) {
  const icon = ({ 1: '◆', 2: '◆◆', 3: '◆◆◆', reaction: '⟲', free: '◇' } as Record<string, string>)[String(fields['actions'] ?? fields['cast'])];
  if (icon) fields = { ...fields, act: icon };
  const clean = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, field(v)]).filter(([, v]) => v !== '' && v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));
  return { title: d.name, type, fields: clean, body: html(d.system.description?.value ?? '') };
}

function hazard(d: Doc) {
  const { attributes, details } = d.system;
  const complex = !!details.isComplex;
  const stealth = attributes.stealth?.value;
  const stealthNote = html(attributes.stealth?.details ?? '');
  const dc = ruTerms ? 'КС' : 'DC';
  const stealthValue = typeof stealth === 'number' ? (complex ? (stealth >= 0 ? `+${stealth}` : String(stealth)) : `${dc} ${10 + stealth}`) : '';
  const result = entry(d, 'pf2e-hazard', {
    source: `https://github.com/foundryvtt/pf2e/blob/${commit}/${d.file}`,
    level: details.level.value,
    complexity: complex ? (ruTerms ? 'Сложная' : 'Complex') : (ruTerms ? 'Простая' : 'Simple'),
    traits: traitsOf(d),
    stealth: [stealthValue, stealthNote].filter(Boolean).join(' '),
    ...((attributes.hasHealth ?? attributes.hp?.max) ? {
      ac: attributes.ac?.value,
      hardness: attributes.hardness,
      hp: attributes.hp?.max,
    } : {}),
  });
  const section = (title: string, value: string) => value ? `**${title}** ${html(value)}` : '';
  const defense = [
    ...Object.entries(d.system.saves ?? {}).filter(([, save]) => !!(save as { value?: number }).value)
      .map(([type, save]) => {
        const { value, saveDetail } = save as { value: number; saveDetail?: string };
        return `**${saveOrSkill(type)}** ${value >= 0 ? '+' : ''}${value}${saveDetail ? ` ${html(saveDetail)}` : ''}`;
      }),
    ...['immunities', 'weaknesses', 'resistances'].map((key) => {
      const values = (attributes[key] ?? []).map(({ type, value }: { type: string; value?: number }) =>
        [trait(type), value].filter((x) => x !== undefined).join(' '));
      return values.length ? `**${term(`PF2E.${cap(key)}Label`, cap(key))}** ${values.join(', ')}` : '';
    }),
  ].filter(Boolean).join(' · ');
  const actions = (d.items ?? []).filter((item) => item.type === 'action' && open(item))
    .map((item) => section([item.name, GLYPHS[String(actionsOf(item))]].filter(Boolean).join(' '), item.system.description?.value ?? ''));
  return { ...result, body: [
    html(details.description ?? ''),
    section(ruTerms ? 'Отключение' : 'Disable', details.disable),
    defense,
    ...actions,
    section(ruTerms ? 'Последовательность действий' : 'Routine', details.routine),
    section(ruTerms ? 'Сброс' : 'Reset', details.reset),
  ].filter(Boolean).join('\n\n') };
}

// ---------- Build ----------
const commit = fetchData();
lang = JSON.parse(fs.readFileSync(path.join(CACHE, 'static/lang/en.json'), 'utf8'));
const data = Object.fromEntries(PACKS.map((p) => [p, pack(p)]));
for (const list of Object.values(data)) for (const d of list) names.set(d._id, d.name);

type EntryOf = [Doc, string, (d: Doc) => ReturnType<typeof entry>];
const fromPack = (name: string, make: EntryOf[2]): EntryOf[] =>
  data[name]!.filter(open)
    .sort((a, b) => Number(Object.hasOwn(CORE_BOOKS, pub(b).title)) - Number(Object.hasOwn(CORE_BOOKS, pub(a).title)))
    .map((d) => [d, name, make]);
const entryOf: EntryOf[] = [
  ...fromPack('conditions', (d) => entry(d, 'pf2e-condition', d.system.value?.isValued ? { valued: true } : {})),
  ...fromPack('actions', (d) => entry(d, 'pf2e-action', { actions: String(actionsOf(d) ?? ''), traits: traitsOf(d) })),
  ...fromPack('bestiary-ability-glossary-srd', (d) => entry(d, 'pf2e-ability', { actions: String(actionsOf(d) ?? ''), traits: traitsOf(d) })),
  ...fromPack('spells', spell),
  ...fromPack('classes', (d) => entry(d, 'pf2e-class', { hp: d.system.hp, key: (d.system.keyAbility?.value ?? []).map(ability).join(ruTerms ? ' или ' : ' or ') })),
  ...fromPack('ancestries', (d) => entry(d, 'pf2e-ancestry', {
    hp: d.system.hp,
    size: term(`PF2E.ActorSize${({ tiny: 'Tiny', sm: 'Small', med: 'Medium', lg: 'Large', huge: 'Huge', grg: 'Gargantuan' } as Record<string, string>)[d.system.size]}`, d.system.size),
    speed: d.system.speed ? feet(d.system.speed) : '',
    boosts: boosts(d.system.boosts),
    traits: traitsOf(d),
  })),
  ...fromPack('heritages', (d) => entry(d, 'pf2e-heritage', { ancestry: d.system.ancestry?.name ?? (ruTerms ? 'Универсальное' : 'versatile') })),
  ...fromPack('backgrounds', (d) => entry(d, 'pf2e-background', { boosts: boosts(d.system.boosts), skills: [...(d.system.trainedSkills?.value ?? []).map(skill), ...(d.system.trainedSkills?.lore ?? [])] })),
  ...fromPack('feats', feat),
  ...fromPack('equipment', item),
  ...fromPack('class-features', (d) => feat(d, 'pf2e-class-feature')),
  ...fromPack('hazards', hazard),
  ...fromPack('pathfinder-monster-core-2', hazard).filter(([d]) => d.type === 'hazard'),
];
// Keep existing titles stable. New types may share the title of an earlier action, feat or item.
const seen = new Set<string>();
const selected = entryOf.filter(([d, name]) => {
  const key = name === 'class-features' || d.type === 'hazard' ? `${name}/${d.name}` : d.name;
  if (seen.has(key)) return false;
  seen.add(key);
  linked.add(d.name);
  return true;
});
for (const n of linked) linkedLower.set(n.toLowerCase().replace(/-/g, ' '), n);
const unique = selected.map(([d, , make]) => make(d));
const monsters = CREATURE_PACKS.flatMap((name) =>
  data[name]!.filter((d) => d.type === 'npc' && open(d)).map((d) => ({ pack: name, doc: d, card: creature(d, name) })),
);
const cards = monsters.map(({ card }) => card);

// ---------- The Russian translation ----------
const ru = fetchRu();
ruTerms = readRu('pf2e-terms.json', 'pf2e.json');
// A doc in Russian: its name and text, the fields the translation has (spells: range, targets, duration…), and for a
// creature — its abilities, strikes and gear by item id, its spells by name.
function translated(d: Doc, t: Ru): Doc {
  const x: Doc = structuredClone(d);
  if (t.name) x.name = t.name;
  if (t.description) x.system.description = { ...(x.system.description ?? {}), value: t.description };
  for (const [k, at] of [['range', 'range'], ['target', 'target'], ['duration', 'duration'], ['cost', 'cost'], ['requirements', 'requirements']] as const) {
    const v = t[k];
    if (typeof v === 'string' && v.trim() && x.system[at] && typeof x.system[at] === 'object') x.system[at] = { ...x.system[at], value: v };
  }
  if (d.type === 'hazard') {
    for (const [source, target] of [['descriptionHazard', 'description'], ['disable', 'disable'], ['reset', 'reset'], ['routine', 'routine']] as const) {
      if (typeof t[source] === 'string') x.system.details[target] = t[source];
    }
    if (typeof t['stealth'] === 'string' && x.system.attributes.stealth) x.system.attributes.stealth.details = t['stealth'];
  }
  if (x.items) {
    const items = new Map(Array.isArray(t.items) ? t.items.map((item) => [item.id, item]) : Object.entries(t.items ?? {}));
    const spellsRu = ru['spells']!;
    const gearRu = ru['equipment']!;
    const GEAR = ['weapon', 'armor', 'equipment', 'consumable', 'shield', 'backpack', 'treasure'];
    x.items = x.items.map((i) => {
      const it = items.get(i._id) ?? (i.type === 'spell' ? spellsRu[i.name] : GEAR.includes(i.type) ? gearRu[i.name] : undefined);
      if (!it) return i;
      const y = structuredClone(i);
      if (it.name) y.name = it.name;
      if (it.description) y.system.description = { ...(y.system.description ?? {}), value: it.description };
      return y;
    });
  }
  return x;
}
// These disambiguated titles already exist in released adventures and compendium overrides.
const disambiguated = new Set(['Light Step', 'Rapid Affixture', 'Sard']);
const translatedKeys = new Set<string>();
const ruEntries = selected.map(([d, packName, make], i) => {
  const t = ru[packName]?.[d.name];
  const e = t?.name ? make(translated(d, t)) : unique[i]!;
  const title = (t?.name && disambiguated.has(d.name)) || translatedKeys.has(`${e.type}/${e.title}`)
    ? `${e.title} (${d.name})`
    : e.title;
  translatedKeys.add(`${e.type}/${title}`);
  return { ...e, title, en: d.name };
});
const ruAttribution = `Paizo Inc., ORC License; перевод — ${TRANSLATOR} (${TRANSLATION_URL})`;
const ruCards = monsters.flatMap(({ doc, pack, card: en }) => {
  const t = ru[pack]?.[doc.name];
  if (!t?.name) return [];
  const card = creature(translated(doc, t), pack);
  return [{ ...card, id: `${en.id}.ru`, lang: 'ru', origin: { id: en.id, relation: 'translation' as const }, source: { ...en.source, attribution: ruAttribution, translator: TRANSLATOR, url: TRANSLATION_URL } }];
});
const bookTitle = Object.keys(BOOKS).map((name) => name.replace(/^Pathfinder /, '')).join(', ');
const attribution = Object.entries(BOOKS).map(([name, year]) => `${name} © ${year} Paizo Inc.`).join('; ');
fs.mkdirSync(path.join(OUT, 'bestiary'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'compendium'), { recursive: true });
// The pack's fields beside the old ones (shared/oldcards.ts); the system itself — system/pf2e.json, by hand.
fs.writeFileSync(path.join(OUT, 'bestiary/pf2e.json'), JSON.stringify([...cards, ...ruCards].map((c) => ({ ...c, stats: pf2eFields(c.stats as unknown as Record<string, unknown>, c.lang) }))));
fs.writeFileSync(
  path.join(OUT, 'compendium/pf2e.ru.json'),
  JSON.stringify({
    system: 'pf2e',
    lang: 'ru',
    source: { title: bookTitle, attribution: `Paizo Inc.; перевод — ${TRANSLATOR}`, url: TRANSLATION_URL, license: 'ORC', translator: TRANSLATOR },
    entries: ruEntries,
  }),
);
fs.writeFileSync(
  path.join(OUT, 'compendium/pf2e.en.json'),
  JSON.stringify({
    system: 'pf2e',
    lang: 'en',
    source: { title: bookTitle, attribution: 'Paizo Inc.', url: 'https://paizo.com/orclicense', license: 'ORC' },
    entries: unique,
  }),
);
const manifestFile = path.join(OUT, 'content.json');
const old = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { release: 0 };
fs.writeFileSync(
  manifestFile,
  JSON.stringify(
    {
      scryingGlass: 'content', version: 1, id: 'pf2e-core', title: 'Pathfinder 2e: Core Rules and Bestiary', family: 'pf2e', release: old.release || 1,
      cards: cards.length + ruCards.length, books: 2,
      license: `This product is licensed under the ORC License held in the Library of Congress at TX 9-307-067 and available online at various locations including paizo.com/orclicense, azoralaw.com/orclicense, and others. All warranties are disclaimed as set forth therein. Attribution: This product is based on the following Licensed Material: ${attribution} Data from the pf2e system for Foundry VTT (github.com/foundryvtt/pf2e, ${commit.slice(0, 7)}). Scrying Glass uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy (paizo.com/licenses/communityuse). We are expressly prohibited from charging you to use or access this content. Scrying Glass is not published, endorsed, or specifically approved by Paizo. For more information about Paizo Inc. and Paizo products, visit paizo.com. Russian translation: «Русский перевод Pathfinder 2e и Starfinder 2e» for Foundry VTT by ${TRANSLATOR} (${TRANSLATION_URL}), used with the author's permission; that module is distributed under the Open Game License 1.0a and Paizo's Community Use Policy.`,
    },
    null,
    1,
  ) + '\n',
);
console.log(`Russian: creatures ${ruCards.length}, entries ${ruEntries.length}`);
console.log(`English: creatures ${cards.length}, entries ${unique.length}; pf2e ${commit.slice(0, 7)}`);
