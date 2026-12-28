import { describe, expect, it } from 'vitest';
import { hpAmount } from '../src/systems/hpAmount';

describe('combat HP input', () => {
  it('uses a single point for empty buttons and ignores empty Enter', () => {
    expect(hpAmount(' ')).toBeUndefined();
    expect(hpAmount('', -1)).toBe(-1);
    expect(hpAmount('', 1)).toBe(1);
  });
  it('keeps keyboard shortcuts and lets the chosen button set the direction', () => {
    expect(['7', '-7', '−7', ' +7 '].map(v => hpAmount(v))).toEqual([-7, -7, -7, 7]);
    expect(hpAmount('-7', 1)).toBe(7);
    expect(hpAmount('+7', -1)).toBe(-7);
  });
  it('accepts fractional local HP but only whole points for LSS', () => {
    expect(hpAmount('+1,5')).toBe(1.5);
    expect(hpAmount('1.5', -1, true)).toBeUndefined();
  });
  it('never applies invalid input as one point', () => {
    for (const raw of ['0', '-', '+', '1e8', 'Infinity', '1 2', '9007199254740992']) {
      expect(hpAmount(raw, 1)).toBeUndefined();
    }
  });
});
