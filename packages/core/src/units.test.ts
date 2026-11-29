import { describe, expect, it } from 'vitest';
import { cmToFtIn, displayWeight, ftInToCm, inputWeightToKg, kgToLb, lbToKg } from './units';

describe('units', () => {
  it('converts weight both ways', () => {
    expect(kgToLb(80)).toBeCloseTo(176.37, 2);
    expect(lbToKg(kgToLb(72.5))).toBeCloseTo(72.5, 6);
    expect(displayWeight(80, 'kg')).toBe(80);
    expect(displayWeight(80, 'lb')).toBe(176.4);
    expect(inputWeightToKg(176.37, 'lb')).toBeCloseTo(80, 1);
    expect(inputWeightToKg(80, 'kg')).toBe(80);
  });

  it('converts height both ways', () => {
    expect(cmToFtIn(175)).toEqual({ ft: 5, inches: 9 });
    expect(cmToFtIn(182.88)).toEqual({ ft: 6, inches: 0 });
    expect(ftInToCm(5, 9)).toBeCloseTo(175.26, 2);
  });
});
