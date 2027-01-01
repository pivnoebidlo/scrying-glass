import { expect, it } from 'vitest';
import adventures from '../src/modules/adventures/main';
import { renameAdventurePaths, type AdventuresState } from '../src/shared/adventures';
import { baseTheme, resolveSheetStyle } from '../src/shared/sheetTheme';
import { run } from './helpers';

const start: AdventuresState = { list: ['A', 'B'], current: 'A', initialized: true };
const theme = { ...baseTheme, paper: '#241522' };
const installed = [{ id: 'night', title: 'Night', theme }];

it('keeps GM styles by adventure and system, including rename and removal', () => {
  const change = { path: 'A', system: 'vtm5', choice: { selected: 'addon:night' } };
  const a = run(adventures, start, 'setSheetStyle', change);
  const b = run(adventures, a, 'select', { path: 'B' });
  expect(run(adventures, b, 'setSheetStyle', change)).toBe(b);
  expect(b.sheetStyles?.['B']).toBeUndefined();
  const renamed = renameAdventurePaths(b, 'A', 'New');
  expect(renamed.sheetStyles?.['New']?.['vtm5']).toEqual(change.choice);
  expect(renamed.sheetStyles?.['New']?.['other']).toBeUndefined();
  expect(run(adventures, renamed, 'unmark', { path: 'New' }).sheetStyles).toEqual({});
});

it('applies only the selected style, falling back when an add-on is gone', () => {
  const choice = { selected: 'addon:night', custom: baseTheme };
  expect(resolveSheetStyle(choice, baseTheme, installed).theme).toEqual(theme);
  expect(resolveSheetStyle(choice, baseTheme, []).theme).toEqual(baseTheme);
  expect(resolveSheetStyle({ ...choice, selected: 'plain' }, theme).theme).toBeUndefined();
  expect(resolveSheetStyle({ ...choice, selected: 'custom' }, theme).theme).toEqual(baseTheme);
});

it('rejects invalid custom colours before persisting a GM choice', () => {
  const choice = { selected: 'custom', custom: { ...baseTheme, ink: 'url(file)' } };
  expect(run(adventures, start, 'setSheetStyle', { path: 'A', system: 'example', choice })).toBe(start);
});

it('respects explicit system targets and allows an explicitly universal theme', () => {
  const choice = { selected: 'addon:night' };
  const packs = installed.map(item => ({ ...item, systems: ['vtm5'] }));
  expect(resolveSheetStyle(choice, baseTheme, packs, 'vtm5').theme).toEqual(theme);
  expect(resolveSheetStyle(choice, baseTheme, packs, 'fate-core').theme).toEqual(baseTheme);
  expect(resolveSheetStyle(choice, baseTheme, [{ ...installed[0]!, systems: [] }], 'fate-core').theme).toEqual(theme);
});

it('allows explicit settings for another existing adventure without changing the open one', () => {
  const change = { path: 'B', system: 'example', fromSettings: true, choice: { selected: 'addon:night' } };
  const result = run(adventures, start, 'setSheetStyle', change);
  expect(result.sheetStyles?.['B']?.['example']).toEqual(change.choice);
  expect(result.current).toBe('A');
  expect(result.sheetStyles?.['A']).toBeUndefined();
  expect(run(adventures, start, 'setSheetStyle', { ...change, path: 'gone' })).toBe(start);
});
