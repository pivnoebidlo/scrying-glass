import type { Note, RevealKind } from '../../shared/notes';
import type { HandoutsState } from './types';

export interface SharedHandout {
  id: string;
  kind: RevealKind;
  open: boolean;
  note: Note | null;
}

// Never send the answer, hidden text or file path to a phone before the reveal.
export function sharedHandout(s: HandoutsState): SharedHandout | undefined {
  if (!s.current || !s.note?.interaction || !s.reveal) return;
  const { interaction, ...front } = s.note;
  const { kind, hidden } = interaction;
  const note = kind === 'seal' ? (s.reveal.open ? front : null)
    : !s.reveal.open ? front
    : { ...front, text: kind === 'heat' ? [front.text, hidden].filter(Boolean).join('\n\n') : hidden,
      ...(kind === 'flip' ? { marks: [], strokes: [], signature: '' } : {}) };
  return { ...s.reveal, kind, note };
}
