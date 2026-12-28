import { describe, expect, it } from 'vitest';
import portraits from '../src/modules/portraits/main';
import { inTrayOrder, type PortraitsState } from '../src/modules/portraits/types';
import { ctx, run } from './helpers';

describe('портреты', () => {
  it('«игроки не знают имени»: переключается; старые сохранения дополняются', () => {
    let s = run(portraits, portraits.initialState, 'toggleUnknown', { path: 'a.png' });
    expect(s.unknown).toEqual(['a.png']);
    s = run(portraits, s, 'toggleUnknown', { path: 'a.png' });
    expect(s.unknown).toEqual([]);
    const old = { ...portraits.initialState, unknown: undefined } as unknown as PortraitsState;
    expect(portraits.init!(old, ctx()).unknown).toEqual([]);
  });

  it('the portraits on screen follow the order of the tray; those not in it stay after them', () => {
    expect(inTrayOrder(['a', 'b', 'loose', 'c'], ['c', 'x', 'a', 'b'])).toEqual(['c', 'a', 'b', 'loose']);
    expect(inTrayOrder([], ['a'])).toEqual([]);
  });
});

describe('листы персонажей', () => {
  it('показывает персонажей без портрета и не дублирует уже видимые плитки', async () => {
    const { withSheets } = await import('../src/modules/portraits/sheets');
    const group = { key: 'Game/party', title: 'Партия', order: 0,
      items: [{ path: 'Game/party/a.jpg', kind: 'image' as const, name: 'a.jpg' }] };
    const card = (name: string, folder = group.key, images: string[] = []) => ({
      ref: { id: name, scope: 'vault' as const }, folder, name, images, kind: 'character' as const, side: 'party' as const,
      lang: 'ru', system: 'other', tags: [], portrait: null, subtitle: '', rank: null,
      combat: { hp: null, ac: null, initiative: 0 },
    });
    const [party] = withSheets([group], [
      card('А', group.key, ['Game/party/a.jpg']), card('Б'), card('В', 'Game/party/sub', ['other/v.jpg']),
      card('Г', 'Game/party2'), { ...card('Д'), kind: 'npc' }, { ...card('Е'), ref: { id: 'e', scope: 'library' } },
    ]);
    expect(party?.members.map(c => c.name)).toEqual(['А','Б','В']);
    expect(party?.standalone.map(c => c.name)).toEqual(['Б','В']);
    expect(party?.count).toBe(3);
  });
});
