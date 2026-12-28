import type { CardSummary } from '../../shared/cards';
import type { Group } from './library';

// A character file may have no image, or use one from outside the party folder.
export function withSheets(groups: Group[], cards: CardSummary[]) {
  const sheets = cards.filter(c => c.kind === 'character' && c.ref.scope === 'vault' && c.folder !== undefined);
  return groups.map(group => {
    const members = sheets.filter(c => c.folder === group.key || c.folder?.startsWith(group.key + '/'))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru', { numeric: true }));
    const paths = new Set(group.items.map(f => f.path));
    const standalone = members.filter(c => !c.images.some(p => paths.has(p)));
    return { ...group, members, standalone, count: group.items.length + standalone.length };
  });
}
