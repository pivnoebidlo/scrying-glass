import { expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanVault } from '../src/main/scan';
import { serveFile } from '../src/main/assets';
import maps from '../src/modules/maps/main';
import scene from '../src/modules/scene/main';
import { fileKind, roleAccepts } from '../src/shared/vault';
import { changeVideo, elapsed, startVideo } from '../src/shared/video';
import { ctx, run } from './helpers';

it('accepts movies for maps and backgrounds without treating them as portraits or tracks', () => {
  for (const path of ['river.MP4', 'lava.webm']) {
    expect(fileKind(path)).toBe('video');
    expect(roleAccepts('maps', path)).toBe(true);
    expect(roleAccepts('backgrounds', path)).toBe(true);
    expect(roleAccepts('party', path)).toBe(false);
    expect(roleAccepts('music', path)).toBe(false);
  }
  expect(fileKind('fake.mp4.exe')).toBeNull();
});

it('keeps video maps, fog and scene backgrounds across rescans and serves byte ranges', async () => {
  const root = mkdtempSync(join(tmpdir(), 'sg-movies-'));
  try {
    for (const [file, type] of [['maps/river.MP4', 'video/mp4'], ['backgrounds/fire.webm', 'video/webm']] as const) {
      mkdirSync(join(root, file.split('/')[0]!));
      writeFileSync(join(root, file), '01234');
      const response = serveFile(join(root, file), new Request('https://example.test/', { headers: { range: 'bytes=1-3' } }));
      expect(response.status).toBe(206);
      expect(response.headers.get('Content-Type')).toBe(type);
      expect(await response.text()).toBe('123');
    }
    const context = ctx(scanVault(root));
    const path = 'maps/river.MP4';
    const op = { kind: 'rect', mode: 'reveal', x: 0, y: 0, w: 0.5, h: 1 };
    const shown = run(maps, maps.initialState, 'show', { path });
    const edited = run(maps, shown, 'addFog', { path, op });
    const paused = run(maps, edited, 'video', 'pause');
    expect(paused.video?.started).toBeNull();
    expect(maps.onTreeChange!(paused, context).maps[path]?.fog.ops).toEqual([op]);
    expect(run(maps, paused, 'show', { path: 'image.jpg' }).video).toBeUndefined();
    const bg = run(scene, scene.initialState, 'set', { path: 'backgrounds/fire.webm', fit: 'cover' });
    expect(scene.onTreeChange!(bg, context).background).toBe('backgrounds/fire.webm');
    expect(bg.video?.volume).toBe(0);
    rmSync(join(root, path));
    expect(maps.onTreeChange!(paused, ctx(scanVault(root))).video).toBeUndefined();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

it('shares a playback clock between late displays, pauses, resumes and restarts', () => {
  const p = startVideo('movie.mp4', 1000)!;
  const paused = changeVideo(p, 'pause', 3500);
  expect(elapsed(paused, 9500)).toEqual(2.5);
  const resumed = changeVideo(paused, 'play', 10000);
  expect(elapsed(resumed, 11000)).toEqual(3.5);
  const restart = changeVideo(resumed, 'restart', 11500);
  expect(elapsed(restart, 12000)).toEqual(0.5);
  expect(changeVideo(restart, { volume: 2 }).volume).toEqual(1);
  expect(changeVideo(restart, { volume: -1 }).volume).toEqual(0);
});
