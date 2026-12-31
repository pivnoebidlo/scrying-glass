import { strToU8, zipSync } from 'fflate';
import { readEntry } from './zip';
import { CONTENT_MANIFEST, validContent } from '../shared/content';
import { readThemeListing, type ThemeListing } from '../shared/sheetTheme';

const STYLE = 'themes/sheet.json';

// Keep the downloadable file usable via Settings → System data from a file.
export function themeArchive(id: string, title: string, release: number, theme: ThemeListing) {
  const manifest = { scryingGlass: 'content', version: 1, id, title, release, family: 'sheet-themes', themeSystems: theme.systems };
  return zipSync({
    [CONTENT_MANIFEST]: strToU8(JSON.stringify(manifest)),
    [STYLE]: strToU8(JSON.stringify(theme.style)),
  });
}

// Never install a foreign package's system, books or destination id as part of a theme.
export async function checkedTheme(file: string, expected: ThemeListing | undefined) {
  const manifest = await readEntry(file, CONTENT_MANIFEST);
  const m = manifest && validContent(JSON.parse(manifest.toString('utf8')));
  const style = await readEntry(file, STYLE);
  const theme = style && m && readThemeListing({ systems: m.themeSystems, style: JSON.parse(style.toString('utf8')) });
  if (!theme || JSON.stringify(theme) !== JSON.stringify(readThemeListing(expected))) throw new Error('repo:theme');
  return theme;
}
