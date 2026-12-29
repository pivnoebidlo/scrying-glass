import { afterEach, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { folderFiles, readPack, writePack, type PackManifest } from '../src/main/packs';
import { publicationFilter } from '../src/main/publicAdventure';
import { setRoleNames } from '../src/shared/vault';

let tmp = '';
afterEach(() => {
  setRoleNames(null);
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  tmp = '';
});

it('publishes the adventure without the party but keeps the local transfer complete', async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sg-public-'));
  const folder = path.join(tmp, 'A');
  const manifest: PackManifest = { scryingGlass: 'adventure', version: 1, name: 'A', exported: 1, app: 'test', music: true };
  for (const file of ['party/Hero/sheet.json', 'party/Hero/pic.jpg', 'Игроки/private.pdf', 'characters/Hero.json',
    'art/Hero.png', 'characters/npc.json', 'monsters/ogre.json', 'maps/map.png']) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), '{}');
  }
  const hero = { scope: 'vault', id: 'hero' } as const;
  const other = { scope: 'library', id: 'other' } as const;
  const ogre = { scope: 'library', id: 'ogre' } as const;
  const portrait = 'A/art/Hero.png';
  const { clean, exclude } = publicationFilter('A', [
    { ref: hero, file: 'A/characters/Hero.json', images: [portrait], kind: 'character' },
    { ref: other, images: [], kind: 'character' },
    { ref: ogre, images: [], kind: 'monster' },
  ]);
  const enemy = { side: 'enemy', card: ogre };
  const slices = {
    maps: { 'A/maps/map.png': { tokens: [{ side: 'party' }, { portrait }, { side: 'enemy' }], pins: [{ cards: [other, hero, ogre] }] } },
    encounters: [{ combatants: [{ side: 'party' }, { card: hero, side: 'enemy' }, { card: other }, enemy] }],
    scenes: [{ portraits: { paths: [portrait] }, tray: { portraits: ['A/party/Hero/pic.jpg'] } }],
    tray: { portraits: [portrait] }, order: { 'monsters:A/party': ['vault:hero'], 'monsters:A/characters': ['hero', 'npc'], 'A/art': [portrait] }, names: { [portrait]: 'Hero' },
  };
  const original = structuredClone(slices);
  const visible = folderFiles(folder, true, true, exclude).map(f => f.rel).sort();
  expect(visible).toEqual(['characters/npc.json', 'maps/map.png', 'monsters/ogre.json']);
  for (const publish of [true, false]) {
    const out = path.join(tmp, String(publish) + '.sgpack');
    await writePack(out, { folder, manifest, slices: publish ? clean(slices) : slices, library: [], exclude: publish ? exclude : undefined });
    const target = path.join(tmp, String(publish));
    const pack = await readPack(out, target);
    const root = path.join(target, 'files/A');
    if (publish) {
      expect(folderFiles(root, true).map(f => f.rel).sort()).toEqual(visible);
      expect(fs.readdirSync(path.join(root, 'party'))).toEqual([]);
      expect(pack.slices.maps).toEqual({ 'A/maps/map.png': { tokens: [{ side: 'enemy' }], pins: [{ cards: [ogre] }] } });
      expect(pack.slices.order['monsters:A/characters']).toEqual(['npc']);
      expect(pack.slices.encounters).toEqual([{ combatants: [enemy] }]);
      expect(JSON.stringify(pack.slices)).not.toMatch(/hero|party|other/i);
    } else {
      expect(pack.slices).toEqual(original);
      expect(folderFiles(root, true)).toHaveLength(8);
    }
  }
});

it('respects custom party names and does not mistake an adventure name for a folder role', () => {
  setRoleNames({ party: ['Герои'] });
  const filter = publicationFilter('Герои', []);
  expect(filter.exclude('chapter/ГЕРОИ/Anna.png')).toBe(true);
  expect(filter.exclude('characters/npc.png')).toBe(false);
});
