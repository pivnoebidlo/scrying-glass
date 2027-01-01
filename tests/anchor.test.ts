import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, it } from 'vitest';
import { anchorVault } from '../src/main/anchor';
import { scanVault } from '../src/main/scan';
import { allFiles } from '../src/shared/vault';
import { currentSystem, shownAdventures } from '../src/shared/adventures';
import { parseNote } from '../src/shared/notes';
import { SYSTEMLESS } from '../src/systems';
import type { Scene } from '../src/modules/scenes/types';

it.each(['ru', 'en'])('opens an offline, editable, system-neutral demo (%s)', lang => {
  const parent = mkdtempSync(join(tmpdir(), 'anchor-'));
  try {
    const open = () => anchorVault(parent, join(__dirname, '../resources/anchor'), lang);
    const root = open();
    const files = new Set(allFiles(scanVault(root)).map(f => f.path));
    const { adventures, scenes, journal, maps } = JSON.parse(readFileSync(join(root, '.scrying-glass/state.json'), 'utf8')).modules;
    expect(currentSystem(adventures)).toBe(SYSTEMLESS);
    expect(shownAdventures(adventures)).toEqual([adventures.current]);
    expect(scenes.scenes).toHaveLength(6);
    for (const scene of scenes.scenes as Scene[]) {
      expect(scene.guide?.tip).toBeTruthy();
      for (const p of Object.values(scene.tray!).flat()) {
        if (p.startsWith('sound:')) expect(existsSync(join(__dirname, '../resources/sounds', p.slice(6)))).toBe(true);
        else expect(files.has(p), p).toBe(true);
        if (p.endsWith('.note.json')) expect(parseNote(JSON.parse(readFileSync(join(root, p), 'utf8')))?.text).toBeTruthy();
      }
      if (scene.map.path) expect(maps.maps[scene.map.path].weather).toEqual(scene.map.weather);
    }
    const page = journal.pinned[adventures.current][0];
    expect(files.has(page)).toBe(true);
    writeFileSync(join(root, page), 'edited');
    expect(readFileSync(join(open(), page), 'utf8')).toBe('edited');
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

it('keeps Russian scenes, journal, handouts and tokens separate from an edited English copy', () => {
  const parent = mkdtempSync(join(tmpdir(), 'anchor-languages-'));
  try {
    const open = (language: string) => anchorVault(parent, join(__dirname, '../resources/anchor'), language);
    const english = open('en');
    const page = allFiles(scanVault(english), 'page')[0]!.path;
    writeFileSync(join(english, page), 'My campaign');
    const russian = open('ru');
    expect(russian).not.toBe(english);
    const { scenes, maps } = JSON.parse(readFileSync(join(russian, '.scrying-glass/state.json'), 'utf8')).modules;
    const files = scanVault(russian);
    const journal = readFileSync(join(russian, allFiles(files, 'page')[0]!.path), 'utf8');
    for (const scene of scenes.scenes as Scene[]) {
      expect(scene.name).toMatch(/[а-я]/i);
      for (const text of Object.values(scene.guide!)) {
        expect(text).toMatch(/[а-я]/i);
        expect(journal).toContain(text);
      }
      if (scene.map.path) expect(maps.maps[scene.map.path].tokens[0].name).toBe('Морячка');
    }
    const notes = allFiles(files, 'note');
    expect(notes).toHaveLength(3);
    for (const note of notes) expect(JSON.parse(readFileSync(join(russian, note.path), 'utf8')).text).toMatch(/[а-я]/i);
    expect(readFileSync(join(open('en'), page), 'utf8')).toBe('My campaign');
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
