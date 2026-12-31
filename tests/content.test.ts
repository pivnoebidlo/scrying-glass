import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { validContent } from '../src/shared/content';

// Content of systems installed to a library (main/content.ts); the built-in cards read it (main/cards.ts).
vi.mock('electron', () => ({ app: { getAppPath: () => process.cwd() }, BrowserWindow: { getAllWindows: () => [] } }));
const { installContent, installedContent, installedSheetThemes, removeContent } = await import('../src/main/content');
const { getCard, initCards, reloadBuiltin } = await import('../src/main/cards');

const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-content-'));
afterAll(() => fs.rmSync(lib, { recursive: true, force: true }));
initCards(lib);

const manifest = { scryingGlass: 'content', version: 1, id: 'test-beasts', title: 'Test beasts', family: 'dnd5e', release: 2 };
const card = { format: 1, id: 'test-owlbear', kind: 'monster', system: 'dnd5e-2024', lang: 'en', name: 'Owlbear', portraits: [], tags: [], notes: '', stats: {} };
function pack(files: Record<string, string>): string {
  const file = path.join(lib, `pack-${Math.random().toString(36).slice(2)}.sgcontent`);
  fs.writeFileSync(file, zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
  return file;
}

describe('content of systems', () => {
  it('a manifest from someone else: only what is known', () => {
    expect(validContent({ ...manifest, evil: 1 })).toEqual(manifest);
    expect(validContent({ ...manifest, id: '../x' })).toBeNull();
    expect(validContent({ ...manifest, scryingGlass: 'system' })).toBeNull();
    expect(validContent(JSON.parse(fs.readFileSync('content/dnd5e-srd/content.json', 'utf8')))).toMatchObject({ id: 'dnd5e-srd', family: 'dnd5e' });
  });

  it('installs, keeps only its own files, gives built-in cards; removed — they are gone', async () => {
    const file = pack({
      'content.json': JSON.stringify(manifest),
      'bestiary/beasts.json': JSON.stringify([card]),
      'bestiary/../../evil.json': '[]',
      'scripts/run.js': 'alert(1)',
    });
    expect(await installContent(file)).toMatchObject({ id: 'test-beasts', release: 2 });
    const dir = path.join(lib, 'content', 'test-beasts');
    expect(fs.readdirSync(dir).sort()).toEqual(['bestiary', 'content.json']);
    expect(installedContent().map((c) => c.id)).toEqual(['test-beasts']);
    reloadBuiltin();
    expect(getCard({ scope: 'srd', id: 'test-owlbear' })?.name).toBe('Owlbear');
    expect(removeContent('test-beasts')).toBe(true);
    reloadBuiltin();
    expect(getCard({ scope: 'srd', id: 'test-owlbear' })).toBeNull();
  });

  it('a file without a good manifest is refused, nothing is left', async () => {
    await expect(installContent(pack({ 'bestiary/x.json': '[]' }))).rejects.toThrow();
    expect(installedContent()).toEqual([]);
    expect(fs.readdirSync(path.join(lib, 'content'))).toEqual([]);
  });
});

it('installs, updates and removes a standalone sheet theme without a system', async () => {
  const theme = JSON.parse(fs.readFileSync('content/midnight-sheet/themes/sheet.json', 'utf8'));
  const addon = (release: number, style: object) => pack({
    'content.json': JSON.stringify({ ...manifest, id: 'my-theme', family: 'universal', release }),
    'themes/sheet.json': JSON.stringify(style),
  });
  await installContent(addon(1, theme));
  expect(installedSheetThemes()).toEqual([{ id: 'my-theme', title: manifest.title, theme }]);
  await installContent(addon(2, { ...theme, ink: '#123456' }));
  expect(installedSheetThemes().map(x => x.theme.ink)).toEqual(['#123456']);
  expect(removeContent('my-theme')).toBe(true);
  expect(installedSheetThemes()).toEqual([]);
});

it('checks theme compatibility and colours against the listing before installation', async () => {
  const { themeArchive, checkedTheme } = await import('../src/main/themeContent');
  const { baseTheme, readThemeListing } = await import('../src/shared/sheetTheme');
  const theme = { systems: ['vtm5'], style: baseTheme };
  const file = path.join(lib, 'theme.sgcontent');
  fs.writeFileSync(file, themeArchive('night', 'Night', 1, theme));
  expect(await checkedTheme(file, theme)).toEqual(theme);
  expect(readThemeListing({ style: baseTheme })).toBeUndefined();
  await expect(checkedTheme(file, { ...theme, systems: [] })).rejects.toThrow('repo:theme');
  await expect(checkedTheme(file, { ...theme, style: { ...baseTheme, paper: '#112233' } })).rejects.toThrow('repo:theme');
});

it('previews standalone theme files without installing them or guessing compatibility', async () => {
  const { themeArchive, readThemeFile } = await import('../src/main/themeContent');
  const { baseTheme } = await import('../src/shared/sheetTheme');
  const before = installedSheetThemes();
  for (const systems of [[], ['vtm5'], ['dnd5e-2014', 'dnd5e-2024']]) {
    const file = path.join(lib, 'pick.sgcontent');
    fs.writeFileSync(file, themeArchive('night', 'Night', 1, { systems, style: baseTheme }));
    expect(await readThemeFile(file)).toEqual({ id: 'night', title: 'Night', systems, theme: baseTheme });
  }
  expect(installedSheetThemes()).toEqual(before);
  const missing = pack({ 'content.json': JSON.stringify({ ...manifest, family: 'sheet-themes' }), 'themes/sheet.json': JSON.stringify(baseTheme) });
  await expect(readThemeFile(missing)).rejects.toThrow('repo:theme');
  await expect(readThemeFile(pack({ 'content.json': JSON.stringify(manifest) }))).rejects.toThrow('repo:theme');
});
