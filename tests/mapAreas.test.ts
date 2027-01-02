import { expect, it } from 'vitest';
import { boxCorners, dragBox, editTactics, templateAt, templatesInBox, type Feature } from '../src/modules/maps/tactics';
import { measurement } from '../src/modules/maps/tacticalRender';
import { getLang, setLang } from '../src/shared/i18n';

const img = { w: 1600, h: 800 };
const grid = { on: true, cells: 20, ox: .25, oy: .5 };
const start = { x: .21, y: .26 };
const end = { x: .37, y: .46 };
const rect: Feature = { kind: 'rectangle', id: 'r', ...dragBox(start, end, false, img, grid)! };

it('snaps both corners to an offset grid even when drawing backwards', () => {
  const reverse = { ...rect, ...dragBox(end, start, false, img, grid)! };
  for (const f of [rect, reverse]) {
    const corners = boxCorners(f, img);
    expect(corners[0]!.x).toBeCloseTo(.2125);
    expect(corners[0]!.y).toBeCloseTo(.25);
    expect(corners[3]!.x).toBeCloseTo(.3625);
    expect(corners[3]!.y).toBeCloseTo(.45);
    expect(editTactics({}, { add: f }).features).toEqual([f]);
  }
  expect(dragBox(start, start, true, img, grid)).toBeUndefined();
});

it('measures full sides, radius and length in the chosen units', () => {
  const square: Feature = { kind: 'square', id: 's', ...dragBox(start, end, true, img, grid)! };
  const circle: Feature = { kind: 'circle', id: 'c', a: { x: .1, y: .2 }, b: { x: .25, y: .2 } };
  const previous = getLang();
  setLang('ru');
  expect(measurement(rect, img, 20)).toBe('3 × 2 кл.');
  expect(measurement(square, img, 20, true)).toBe('15 × 15 фт');
  expect(measurement(circle, img, 20, true)).toBe('R 15 фт');
  setLang('en');
  expect(measurement({ ...circle, kind: 'ruler' }, img, 20)).toBe('3 cells');
  expect(measurement({ ...circle, kind: 'cone' }, img, 20, true)).toBe('15 ft');
  setLang(previous);
});

it('selects a cone only inside its sector, and deletes templates without touching local effects', () => {
  const cone: Feature = { kind: 'cone', id: 'k', a: { x: .5, y: .5 }, b: { x: .7, y: .5 } };
  const cloud: Feature = { ...rect, kind: 'poison', id: 'p', color: '#000000' };
  const features = [cone, rect, cloud];
  expect(templateAt(features, { x: .65, y: .55 }, img, 2, true)).toBe(cone);
  expect(templateAt(features, { x: .51, y: .6 }, img, 2, true)).toBeUndefined();
  expect(templateAt(features, rect.a, img, 2, true)).toBe(rect);
  expect(templatesInBox(features, start, end, img)).toEqual([]); // The top edge snapped outside this box.
  expect(templatesInBox(features, { x: .2, y: .24 }, end, img)).toEqual(['r']);
  expect(editTactics({ features }, { removeSelection: ['p', 'k', 'r'], templates: true }).features).toEqual([cloud]);
  const box = dragBox(start, { x: .7, y: .8 }, false, img, grid)!;
  const resized = editTactics({ features }, { resizeBox: 'p', box }).features!;
  expect(resized[2]).toMatchObject({ ...box, color: cloud.color, kind: 'poison' });
  expect(resized[1]).toBe(rect);
});
