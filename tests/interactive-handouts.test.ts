import { expect, it } from 'vitest';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import handouts from '../src/modules/handouts/main';
import { sharedHandout } from '../src/modules/handouts/reveal';
import type { HandoutsState } from '../src/modules/handouts/types';
import { template, templates } from '../src/modules/handouts/templates';
import { parseNote } from '../src/shared/notes';
import { ctx, run } from './helpers';

it.each(templates)('round trips the %s template', id => {
  const note = template(id);
  expect(parseNote(JSON.parse(JSON.stringify(note)))).toEqual(note);
});

it.each(['mail', 'file', 'secret', 'lock'] as const)('only exposes the visible side of %s', id => {
  const note = template(id);
  const state: HandoutsState = { current: 'private/path', note, reveal: { id: 'one', open: false } };
  const closed = sharedHandout(state);
  expect(JSON.stringify(closed)).not.toContain('private/path');
  expect(closed?.note?.interaction).toBeUndefined();
  if (id === 'mail') expect(closed?.note).toBeNull();
  else expect(closed?.note?.text).toBe(note.text);
  const { code, hidden } = note.interaction!;
  if (hidden) expect(JSON.stringify(closed)).not.toContain(JSON.stringify(hidden).slice(1,-1));
  if (code) {
    expect(closed?.note).not.toHaveProperty('code');
    expect(run(handouts, state, 'reveal', { id: 'one', answer: '9999' })).toBe(state);
  }
  expect(run(handouts, state, 'reveal', { id: 'old', answer: code })).toBe(state);
  const open = run(handouts, state, 'reveal', { id: 'one', answer: code });
  expect(sharedHandout(open)?.note?.text).toContain(hidden || note.text);
  expect(sharedHandout(open)?.note?.interaction).toBeUndefined();
  const reset = run(handouts, open, 'flipReveal');
  expect(reset.reveal?.open).toBe(false);
  expect(run(handouts, reset, 'reveal', { id: 'one', answer: code })).toBe(reset);
  expect(sharedHandout(run(handouts, open, 'clear'))).toBeUndefined();
});

it('keeps reveals on unrelated scans and resets them when showing a note again or editing it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sg-interactive-'));
  try {
    const path = 'file.note.json';
    const c = ctx();
    c.vault.resolve = () => join(dir, path);
    writeFileSync(join(dir,path), JSON.stringify(template('file')));
    const start: HandoutsState = run(handouts, { current: null, note: null } as HandoutsState, 'set', { path }, c);
    const open = run(handouts, start, 'flipReveal');
    expect(handouts.onTreeChange!(open,c).reveal).toEqual(open.reveal);
    expect(run(handouts, open, 'set', { path }, c).reveal?.open).toBe(false);
    writeFileSync(join(dir,path), JSON.stringify(template('mail')));
    expect(handouts.onTreeChange!(open,c).reveal?.open).toBe(false);
    expect(sharedHandout({ current: path, note: template('wire') })).toBeUndefined();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
