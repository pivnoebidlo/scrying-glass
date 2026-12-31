// Packs carry data only. No CSS, markup, external images or font URLs.
export const palette = ['paper', 'ink', 'accent', 'trim', 'glow'] as const;
export type SheetTheme = Record<typeof palette[number], string> & {
  font: 'serif' | 'sans';
  highlight?: string;
  first?: string[];
  outline?: string;
  fill?: string;
};

export function readSheetTheme(raw: unknown): SheetTheme | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const data = raw as Record<string, unknown>;
  const theme = { font: data['font'] === 'sans' ? 'sans' : 'serif' } as SheetTheme;
  for (const key of palette) {
    const value = data[key];
    if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) return;
    theme[key] = value;
  }
  for (const key of ['outline', 'fill'] as const) {
    const d = data[key];
    if (typeof d === 'string' && d.length <= 2048 && /^[Mm][MmZzLlHhVvCcSsQqTtAa0-9., +\-]+$/.test(d)) theme[key] = d;
  }
  const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z][a-z0-9_]{0,31}$/.test(v);
  if (id(data['highlight'])) theme.highlight = data['highlight'];
  if (Array.isArray(data['first'])) theme.first = [...new Set(data['first'].slice(0, 32).filter(id))];
  return theme;
}

export const baseTheme: SheetTheme = {
  paper: '#192432', ink: '#f0f3f5', accent: '#7cd6da', trim: '#e5c492', glow: '#285e75', font: 'serif',
};

// An explicit empty list means all systems with a themeable sheet.
export interface ThemeListing {
  systems: string[];
  style: SheetTheme;
}

export function themeTargets(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw) || raw.length > 64 || !raw.every(id => typeof id === 'string' && /^[a-z0-9-]{1,32}$/.test(id))) return;
  return [...new Set<string>(raw)];
}

export function readThemeListing(raw: unknown): ThemeListing | undefined {
  if (!raw || typeof raw !== 'object') return;
  const data = raw as Record<string, unknown>;
  const style = readSheetTheme(data['style']);
  const systems = themeTargets(data['systems']);
  return style && systems ? { style, systems } : undefined;
}

export const themeFits = (targets: string[] | undefined, system: string) => !targets?.length || targets.includes(system);

export interface InstalledTheme {
  systems?: string[];
  id: string;
  title: string;
  theme: SheetTheme;
}

export interface SheetChoice {
  selected: string;
  custom?: SheetTheme;
}

export function resolveSheetStyle(choice: SheetChoice | undefined, original?: SheetTheme, installed?: InstalledTheme[], system = '') {
  const selected = choice?.selected;
  if (selected === 'plain') return { selected, theme: undefined };
  if (selected === 'custom' && choice?.custom) return { selected, theme: choice.custom };
  const addon = installed?.find(item => 'addon:' + item.id === selected && themeFits(item.systems, system));
  if (addon && selected) return { selected, theme: addon.theme };
  return { selected: 'pack', theme: original };
}
