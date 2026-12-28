import type { Dnd5eCharacter } from './character';

export const origins = ['class', 'species', 'other'] as const;
export type Origin = typeof origins[number];
export interface Feature {
  id: string;
  name: string;
  origin: Origin;
  description: string;
  uses?: number;
  recovery?: 'short' | 'long' | 'manual';
}

export const featureKey = (id: string) => 'feature:' + id;
export const MAX_USES = 9999;

// Both the phone endpoint and the sheet must agree on valid, stable counter keys.
export function localFeatures(stats: Dnd5eCharacter): Feature[] {
  const seen = new Set<string>();
  if (!Array.isArray(stats.featureList)) return [];
  return stats.featureList.flatMap(f => {
    if (!f || typeof f.id !== 'string' || !/^[\w-]{1,64}$/.test(f.id) || seen.has(f.id) ||
        typeof f.name !== 'string' || !f.name.trim()) return [];
    seen.add(f.id);
    return [{
      id: f.id, name: f.name.trim(), origin: origins.includes(f.origin) ? f.origin : 'other' as const,
      description: typeof f.description === 'string' ? f.description : '',
      recovery: f.recovery === 'short' || f.recovery === 'long' ? f.recovery : 'manual' as const,
      uses: f.uses && Number.isInteger(f.uses) && f.uses > 0 && f.uses <= MAX_USES ? f.uses : undefined,
    }];
  });
}

// LSS exports headings as bold paragraphs. Keep unstructured text as a single Markdown block.
export function featureNotes(text: string, fallback: string) {
  const notes: { name: string; description: string }[] = [];
  let fenced = false;
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(?:```|~~~)/.test(line)) fenced = !fenced;
    const heading = !fenced && /^(?:#{1,6}\s+(.+)|(?:[-*+]\s+)?\*\*([^*]+)\*\*(.*))$/.exec(line);
    if (heading && (heading[1] || heading[2])?.trim()) {
      notes.push({ name: (heading[1] ?? heading[2]!).trim().replace(/[:：]$/, ''),
        description: (heading[3] ?? '').replace(/^\s*(?:[:：]|[—–-](?=\s))?\s*/, '') });
    } else {
      if (!notes.length && !line.trim()) continue;
      if (!notes.length) notes.push({ name: fallback, description: '' });
      notes[notes.length - 1]!.description += '\n' + line;
    }
  }
  return notes.map(row => ({ ...row, description: row.description.trim() }));
}

export const featureMatch = (query: string, ...text: string[]) => {
  const fold = (s: string) => s.toLowerCase().replaceAll('ё', 'е');
  return fold(text.join(' ')).includes(fold(query.trim()));
};

export interface ResourceControls {
  busy: boolean;
  actions: string[];
  ids: (string | undefined)[];
  send(command: import('../../shared/lssRoom').ResourceCommand): Promise<import('../../shared/lssRoom').HealthResult>;
}

export function featureGroups(stats: Dnd5eCharacter, labels: Record<string, string>) {
  const features = localFeatures(stats);
  return [
    ...origins.map(origin => ({
      title: labels[origin]!,
      rows: features.filter(f => f.origin === origin).map(f => ({ ...f, key: featureKey(f.id) })),
    })),
    ...(['features', 'traits', 'proficiencies'] as const).map(field => ({
      title: labels[field]!,
      rows: featureNotes(stats.text[field] ?? '', labels[field]!).map((row, i) => ({
        ...row, key: field + '-' + i, uses: undefined,
      })),
    })),
  ].filter(group => group.rows.length);
}
