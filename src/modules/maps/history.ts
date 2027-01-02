import { isDeepStrictEqual } from 'node:util';
import type { MapData, MapsState } from './types';

// Reducers replace immutable map records. Keep only the changed fields, never
// references to previous keys (which would keep the entire undo chain alive).
type Key = keyof MapData;
type Step = { key: Key; before: MapData[Key]; after: MapData[Key] };
type History = { undo: Step[]; redo: Step[] };
const histories = new WeakMap<MapData, History>();
const limit = 100;

export function recordEdit(before: MapData, after: MapData, track = true): MapData {
  if (before === after) return before;
  const keys = new Set([...Object.keys(before), ...Object.keys(after)] as Key[]);
  const changed = [...keys].filter(k => before[k] !== after[k] && !isDeepStrictEqual(before[k], after[k]));
  if (!changed.length) return before;
  const { undo, redo } = histories.get(before) ?? { undo: [], redo: [] };
  if (track && changed.length === 1) {
    const key = changed[0]!;
    const step = { key, before: before[key], after: after[key] };
    histories.set(after, { undo: [...undo, step].slice(-limit), redo: [] });
  } else {
    // Travel, paired passages, scene weather and camera follow must never
    // resurrect a transferred token or restore just half a passage.
    const safe = (step: Step) => !changed.includes(step.key);
    histories.set(after, { undo: undo.filter(safe), redo: redo.filter(safe) });
  }
  return after;
}

export function replay(s: MapsState, path: string, direction: 'undo' | 'redo'): MapsState {
  const data = s.maps[path];
  const history = data && histories.get(data);
  const step = history?.[direction]?.at(-1);
  if (!data || !history || !step) return s;
  const value = direction === 'undo' ? step.before : step.after;
  const next = { ...data, [step.key]: value };
  if (value === undefined) delete next[step.key];
  const other = direction === 'undo' ? 'redo' : 'undo';
  histories.set(next, { ...history, [direction]: history[direction].slice(0, -1), [other]: [...history[other], step] });
  return { ...s, maps: { ...s.maps, [path]: next } };
}

// Only button availability goes over IPC. Neither stacks nor flags are saved.
export function withHistoryStatus(s: MapsState): MapsState {
  const history: NonNullable<MapsState['history']> = {};
  for (const [path, data] of Object.entries(s.maps)) {
    const h = histories.get(data);
    if (h) history[path] = { undo: !!h.undo.length, redo: !!h.redo.length };
  }
  return { ...s, history };
}
