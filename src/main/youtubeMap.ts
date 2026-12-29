import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { safeFileName } from '../shared/vault';
import { youtubeId, type ClipError, type ClipResult, type MapClip } from '../shared/youtubeMap';

const run = promisify(execFile);

function executable(name: string) {
  // Finder-launched macOS apps often have only the system PATH.
  if (process.platform === 'darwin') {
    for (const dir of ['/opt/homebrew/bin', '/usr/local/bin']) {
      if (existsSync(join(dir, name))) return join(dir, name);
    }
  }
  return name;
}

export function clipLength({ start, seconds }: MapClip, duration: number) {
  // YouTube rounds durations up. Reserve one second for the dissolve and one for rounding.
  return Math.min(seconds, Math.floor(duration) - start - 2);
}

export function videoArgs(url: string, start: number, seconds: number, output: string) {
  // Play [1..N+1), dissolving its last second into [0..1). The loop then
  // continues on the very next frame. Seeking on input avoids decoding the prefix.
  const filter = '[0:v]fps=30,format=yuv420p,split[body][head];' +
    '[body]trim=start=1,setpts=PTS-STARTPTS[main];[head]trim=end=1,setpts=PTS-STARTPTS[first];' +
    `[main][first]xfade=transition=fade:duration=1:offset=${seconds - 1},format=yuv420p[v]`;
  return ['-nostdin', '-loglevel', 'error', '-xerror', '-protocol_whitelist', 'https,tls,tcp',
    '-rw_timeout', '20000000', '-ss', String(start), '-t', String(seconds + 1), '-i', url,
    '-filter_complex', filter, '-map', '[v]', '-an', '-frames:v', String(seconds * 30),
    '-c:v', 'libvpx-vp9', '-row-mt', '1', '-threads', '4', '-deadline', 'realtime', '-cpu-used', '5',
    '-crf', '35', '-b:v', '2600k', '-progress', 'pipe:1', output];
}

export async function makeMapClip(clip: MapClip, signal: AbortSignal,
  save: (file: string, name: string) => Promise<ClipResult>): Promise<ClipResult> {
  const id = youtubeId(clip?.url);
  if (!id || !Number.isInteger(clip.start) || clip.start < 0 || clip.start > 86400 ||
      !Number.isInteger(clip.seconds) || clip.seconds < 5 || clip.seconds > 120) return { error: 'invalid' };
  let stage: ClipError = 'source';
  let dir: string | undefined;
  try {
    const options = { signal, windowsHide: true, killSignal: 'SIGKILL' as const };
    const { stdout } = await run(executable('yt-dlp'), [
      '--ignore-config', '--no-playlist', '--no-warnings', '--socket-timeout', '15', '--retries', '1',
      '--js-runtimes', 'node', '--simulate', '-f', 'bv[protocol=https][height<=1080][vcodec^=vp9]/bv[protocol=https][height<=1080]',
      '--print', '%(.{title,duration,url,is_live})j', 'https://www.youtube.com/watch?v=' + id,
    ], { ...options, timeout: 60000 });
    const data = JSON.parse(stdout);
    const media = new URL(data.url);
    if (media.protocol !== 'https:' || !media.hostname.endsWith('.googlevideo.com') ||
        data.is_live || !Number.isFinite(data.duration)) return { error: 'source' };
    const length = clipLength(clip, data.duration);
    if (length < 5) return { error: 'range' };
    stage = 'convert';
    dir = await mkdtemp(join(tmpdir(), 'sg-map-'));
    const output = join(dir, 'loop.webm');
    const result = await run(executable('ffmpeg'), videoArgs(data.url, clip.start, length, output),
      { ...options, timeout: 600000 });
    if (!result.stdout.split(/\r?\n/).includes('frame=' + length * 30) || !(await stat(output)).size) {
      return { error: 'convert' };
    }
    if (signal.aborted) return { error: 'cancelled' };
    stage = 'folder';
    const title = safeFileName(String(data.title || id)).slice(0, 50);
    return await save(output, `${title} [${id}] ${clip.start}-${clip.start + length}s.webm`);
  } catch (error) {
    // Don't expose signed stream URLs in errors sent to the renderer.
    if (signal.aborted) return { error: 'cancelled' };
    return { error: (error as NodeJS.ErrnoException).code === 'ENOENT' && stage !== 'folder' ? 'tools' : stage };
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
