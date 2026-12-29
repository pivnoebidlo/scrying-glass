import { isVideo } from './vault';

// One clock for every window. Only commands cross IPC, never individual frames.
export interface Playback {
  started: number | null;
  offset: number;
  volume: number;
}

export type VideoCommand = 'pause' | 'play' | 'restart' | { volume: number };

export function startVideo(path: string | null, now = Date.now()): Playback | undefined {
  return path && isVideo(path) ? { started: now, offset: 0, volume: 0 } : undefined;
}

export function elapsed(p: Playback, now = Date.now()) {
  return p.offset + (p.started === null ? 0 : Math.max(0, now - p.started) / 1000);
}

export function changeVideo(p: Playback, cmd: VideoCommand, now = Date.now()): Playback {
  if (cmd === 'pause') return { ...p, started: null, offset: elapsed(p, now) };
  if (cmd === 'play') return { ...p, started: p.started ?? now };
  if (cmd === 'restart') return { ...p, offset: 0, started: now };
  return Number.isFinite(cmd.volume) ? { ...p, volume: Math.max(0, Math.min(1, cmd.volume)) } : p;
}
