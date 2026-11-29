import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, canScan, parseLimits, recipeUnlocked, scansLeft } from './limits';

describe('limits', () => {
  it('defaults match the spec', () => {
    expect(DEFAULT_LIMITS.free).toEqual({
      scans_per_day: 2,
      recipes: 5,
      planner: false,
      reprojection: false,
    });
    expect(DEFAULT_LIMITS.pro).toEqual({
      scans_per_day: null,
      recipes: null,
      planner: true,
      reprojection: true,
    });
  });

  it('reads remote config and falls back to defaults when it is broken', () => {
    const remote = { ...DEFAULT_LIMITS, free: { ...DEFAULT_LIMITS.free, scans_per_day: 3 } };
    expect(parseLimits(remote).free.scans_per_day).toBe(3);
    expect(parseLimits(null)).toBe(DEFAULT_LIMITS);
    expect(parseLimits({ free: { scans_per_day: -1 } })).toBe(DEFAULT_LIMITS);
  });

  it('allows 2 free scans a day and unlimited on Pro', () => {
    expect(canScan(DEFAULT_LIMITS.free, 0)).toBe(true);
    expect(canScan(DEFAULT_LIMITS.free, 1)).toBe(true);
    expect(canScan(DEFAULT_LIMITS.free, 2)).toBe(false);
    expect(scansLeft(DEFAULT_LIMITS.free, 5)).toBe(0);
    expect(canScan(DEFAULT_LIMITS.pro, 500)).toBe(true);
    expect(scansLeft(DEFAULT_LIMITS.pro, 500)).toBeNull();
  });

  it('opens 5 recipes on free and all on Pro', () => {
    expect(recipeUnlocked(DEFAULT_LIMITS.free, 4)).toBe(true);
    expect(recipeUnlocked(DEFAULT_LIMITS.free, 5)).toBe(false);
    expect(recipeUnlocked(DEFAULT_LIMITS.pro, 29)).toBe(true);
  });
});
