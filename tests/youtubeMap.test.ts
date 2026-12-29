import { expect, it, vi } from 'vitest';
import { youtubeId } from '../src/shared/youtubeMap';
import { clipLength, makeMapClip, videoArgs } from '../src/main/youtubeMap';

const url = 'https://www.youtube.com/watch?v=3Z6Mkfetay8&list=PLuip1-Xv8uKI-fnls0HVKwgZ-Erfw9-W0&index=5';

it('takes only a single YouTube video ID, ignoring playlist links and other parameters', () => {
  expect(youtubeId(url)).toBe('3Z6Mkfetay8');
  expect(youtubeId('https://youtu.be/lo7-cAuGFVI?t=10')).toBe('lo7-cAuGFVI');
  expect(youtubeId('https://m.youtube.com/shorts/lo7-cAuGFVI')).toBe('lo7-cAuGFVI');
  for (const other of ['file:///tmp/x', 'https://youtube.com.example.org/watch?v=3Z6Mkfetay8',
    'https://youtube.com/playlist?list=3Z6Mkfetay8', 'https://youtu.be/lo7-cAuGFVI/other', '--exec']) {
    expect(youtubeId(other)).toBeNull();
  }
});

it('bounds requests before running tools or writing files', async () => {
  const save = vi.fn();
  for (const [start, seconds] of [[-1, 30], [0, 121], [0, 2], [Infinity, 10], [0, 2.5]] as const) {
    expect(await makeMapClip({ url, start, seconds }, new AbortController().signal, save)).toEqual({ error: 'invalid' });
  }
  expect(save).not.toHaveBeenCalled();
});

it('seeks before reading input, limits the source and produces a silent loop', () => {
  expect(clipLength({ url, start: 60, seconds: 30 }, 10800)).toBe(30);
  expect(clipLength({ url, start: 0, seconds: 120 }, 35)).toBe(33);
  const args = videoArgs('video', 60, 30, 'loop.webm');
  expect(args.slice(args.indexOf('-ss'), args.indexOf('-i'))).toEqual(['-ss', '60', '-t', '31']);
  expect(args).toContain('-an');
  expect(args[args.indexOf('-frames:v') + 1]).toBe('900');
  expect(args[args.indexOf('-filter_complex') + 1]).toContain('xfade');
});
