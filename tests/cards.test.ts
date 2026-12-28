import { tree } from './helpers';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

// Built-in bestiary: D&D's package (content/dnd5e-srd, as if installed in the test's library); no windows.
vi.mock('electron', () => ({ app: { getAppPath: () => process.cwd() }, BrowserWindow: { getAllWindows: () => [] } }));

const { setCardsVault, getCard, importCards, initCards, isEditedSrd, listCards, revertSrd, saveCard, setLibrary, updateFromExport, updateInventory } = await import('../src/main/cards');
const { listTrash } = await import('../src/main/trash');

const lib = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-cards-'));
afterAll(() => fs.rmSync(lib, { recursive: true, force: true }));
fs.cpSync('content/dnd5e-srd', path.join(lib, 'content', 'dnd5e-srd'), { recursive: true });
initCards(lib);

const ref = { scope: 'srd' as const, id: 'srd52-goblin-warrior.ru' };

describe('правка встроенных карточек', () => {
  it('правка ложится в библиотеку и заменяет встроенную под той же ссылкой', () => {
    const orig = getCard(ref)!;
    expect(orig).toBeTruthy();
    const out = saveCard('srd', { ...orig, notes: 'Прячется за щитом', stats: { ...(orig.stats as object), ac: 17 } });
    expect(out).toEqual(ref);
    const c = getCard(ref)!;
    expect(c.notes).toBe('Прячется за щитом');
    expect((c.stats as { ac: number }).ac).toBe(17);
    expect(c.origin).toEqual(orig.origin);
    expect(c.overrides).toBeUndefined();
    expect(isEditedSrd(ref)).toBe(true);
    // Среди карточек библиотеки правки нет, у встроенной — пометка.
    const list = listCards();
    expect(list.filter((x) => x.ref.scope === 'library')).toEqual([]);
    expect(list.find((x) => x.ref.id === ref.id)?.edited).toBe(true);
    const file = JSON.parse(fs.readFileSync(path.join(lib, 'cards', `${orig.name}.json`), 'utf8'));
    expect(file.overrides).toBe(ref.id);
  });

  it('повторная правка пишет в тот же файл; правка читается с диска заново', () => {
    saveCard('srd', { ...getCard(ref)!, notes: 'Второй раз' });
    expect(fs.readdirSync(path.join(lib, 'cards'))).toHaveLength(1);
    setLibrary(lib);
    expect(getCard(ref)!.notes).toBe('Второй раз');
  });

  it('«Вернуть как в SRD» — файл правки в корзину, снова встроенная', () => {
    expect(revertSrd(ref)).toBe(true);
    expect(isEditedSrd(ref)).toBe(false);
    expect((getCard(ref)!.stats as { ac: number }).ac).toBe(15);
    expect(listTrash(lib, 'library').map((x) => x.kind)).toEqual(['card']);
    expect(revertSrd(ref)).toBe(false);
  });
});

describe('обновление персонажа из Long Story Short', () => {
  // Экспорт LSS без аватарки — id персонажа в нём нет.
  const lssFile = (name: string, hp: number, extra: object = {}) => {
    const file = path.join(lib, `${name}-${hp}.lss.json`);
    const data = { name: { value: name }, info: { charClass: { value: 'Воин' }, level: { value: 3 } }, vitality: { 'hp-max': { value: hp }, ac: { value: 16 } }, ...extra };
    fs.writeFileSync(file, JSON.stringify({ jsonType: 'character', edition: '2024', data: JSON.stringify(data) }));
    return file;
  };
  const brunos = () => listCards().filter((c) => c.ref.scope === 'library' && c.name === 'Бруно');

  it('preserves local feature IDs and limits across a new LSS export', async () => {
    await importCards([lssFile('Бард', 17)], 'library');
    const ref = listCards().find(c => c.ref.scope === 'library' && c.name === 'Бард')!.ref;
    const card = getCard(ref)!;
    const featureList = [{ id: 'inspire', origin: 'class', name: 'Вдохновение', description: '', uses: 3 }];
    saveCard('library', { ...card, stats: { ...card.stats as object, featureList } });
    updateFromExport(ref, lssFile('Бард', 23), 'lss');
    expect(getCard(ref)?.stats).toMatchObject({ featureList, hpMax: 23 });
  });

  it('keeps the latest stock through a stale editor save and a fresh import', async () => {
    await importCards([lssFile('Стрелок', 20)], 'library');
    const ref = listCards().find((c) => c.ref.scope === 'library' && c.name === 'Стрелок')!.ref;
    const stale = getCard(ref)!;
    expect(updateInventory(ref, { type: 'inventoryAdd', name: 'Стрелы', quantity: 20 }, {})).toBe(true);
    const [item] = getCard(ref)!.inventory!;
    expect(updateInventory(ref, { type: 'inventoryStep', id: item!.id, by: -1 }, {})).toBe(true);
    saveCard('library', { ...stale, notes: 'Метка' });
    updateFromExport(ref, lssFile('Стрелок', 25), 'lss');
    setLibrary(lib);
    expect(getCard(ref)).toMatchObject({ notes: 'Метка', stats: { hpMax: 25 }, inventory: [{ name: 'Стрелы', quantity: 19 }] });
  });

  it('первый импорт — новая карточка; повторный того же имени не создаёт копию, а сообщает о совпадении', async () => {
    const first = await importCards([lssFile('Бруно', 28)], 'library');
    expect([first.count, first.matches]).toEqual([1, []]);
    const again = await importCards([lssFile('Бруно', 31)], 'library');
    expect(again.count).toBe(0);
    expect(again.matches).toHaveLength(1);
    expect(again.matches[0]!.ref).toEqual(brunos()[0]!.ref);
    expect(again.matches[0]!.importer).toBe('lss');
    expect(brunos()).toHaveLength(1);
  });

  it('обновление: новый лист, свои заметки остаются, прежняя версия — в корзину', () => {
    const [b] = brunos();
    saveCard('library', { ...getCard(b!.ref)!, notes: 'Проверен мастером' });
    const before = listTrash(lib, 'library').length;
    expect(updateFromExport(b!.ref, lssFile('Бруно', 31), 'lss')).toEqual(b!.ref);
    const c = getCard(b!.ref)!;
    expect((c.stats as { hpMax: number }).hpMax).toBe(31);
    expect(c.notes).toBe('Проверен мастером');
    expect(brunos()).toHaveLength(1);
    const trash = listTrash(lib, 'library');
    expect(trash.length).toBe(before + 1);
    expect(trash[0]!.title).toContain('before the update from Long Story Short');
  });

  it('«Создать новую» — импорт без сопоставления', async () => {
    const r = await importCards([lssFile('Бруно', 40)], 'library', undefined, true);
    expect([r.count, r.matches]).toEqual([1, []]);
    expect(brunos()).toHaveLength(2);
  });
});

it('uses an available vault portrait without erasing missing paths from a character sheet', () => {
  const root = path.join(lib, 'vault');
  fs.mkdirSync(path.join(root, 'party'), { recursive: true });
  const portraits = ['party/missing.jpg', 'party/ok.jpg'];
  const hero = { ...getCard(ref)!, id: 'hero', kind: 'character', portraits };
  fs.writeFileSync(path.join(root, 'party/hero.json'), JSON.stringify(hero));
  fs.writeFileSync(path.join(root, 'party/ok.jpg'), 'image');
  const scan = () => {
    setCardsVault(root, tree(['party/hero.json', ...portraits]));
    return listCards().find(c => c.ref.id === 'hero')!;
  };
  try {
    expect(scan()).toMatchObject({ portrait: 'party/ok.jpg', images: ['party/ok.jpg'] });
    fs.unlinkSync(path.join(root, 'party/ok.jpg'));
    expect(scan()).toMatchObject({ portrait: null, images: [] });
    expect(getCard({ scope: 'vault', id: 'hero' })?.portraits).toEqual(portraits);
    fs.writeFileSync(path.join(root, 'party/missing.jpg'), 'restored');
    expect(scan().portrait).toBe('party/missing.jpg');
  } finally { setCardsVault(null, null); }
});
