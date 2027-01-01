import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { installedModules } from '../src/main/systemModules';

it('loads only matching, complete rules and UI, independently for each family', () => {
  const root = mkdtempSync(join(tmpdir(), 'sg-systems-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const main = join(root, 'main');
  const renderer = join(root, 'renderer');
  const active = () => installedModules(main, '1.0');
  expect(active()).toEqual([]);
  const sha256 = createHash('sha256').update('ok').digest('hex');
  function catalog(dir: string, release = 1, api = 1, host = '1.0') {
    mkdirSync(dir, { recursive: true });
    const modules = ['a', 'b'].map(family => {
      const file = family + '.js';
      writeFileSync(join(dir, file), 'ok');
      return { family, release: family === 'a' ? release : 1, files: [{ file, sha256 }] };
    });
    writeFileSync(join(dir, 'system-catalog.json'), JSON.stringify({ api, host, modules }));
  }
  catalog(main);
  expect(active()).toEqual([]);
  catalog(renderer);
  expect(active()).toEqual(['a', 'b']);
  writeFileSync(join(renderer, 'a.js'), 'broken');
  expect(active()).toEqual(['b']);
  catalog(renderer, 2);
  expect(active()).toEqual(['b']);
  catalog(renderer, 1, 2);
  expect(active()).toEqual([]);
  catalog(renderer, 1, 1, '2.0');
  expect(active()).toEqual([]);
  catalog(renderer);
  rmSync(join(main, 'b.js'));
  expect(active()).toEqual(['a']);
  writeFileSync(join(main, 'system-catalog.json'), '{');
  expect(active()).toEqual([]);
});
