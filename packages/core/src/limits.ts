import { z } from 'zod';

/**
 * Free and Pro limits (spec section 10). The live values come from one remote config row
 * (`app_config.limits`), so they can change without a release. These are the fallbacks.
 * `null` means unlimited.
 */
const TierSchema = z.object({
  scans_per_day: z.number().int().min(0).nullable(),
  recipes: z.number().int().min(0).nullable(),
  planner: z.boolean(),
  reprojection: z.boolean(),
});

export const LimitsSchema = z.object({ free: TierSchema, pro: TierSchema });

export type TierLimits = z.infer<typeof TierSchema>;
export type Limits = z.infer<typeof LimitsSchema>;
export type Tier = keyof Limits;

export const DEFAULT_LIMITS: Limits = {
  free: { scans_per_day: 2, recipes: 5, planner: false, reprojection: false },
  pro: { scans_per_day: null, recipes: null, planner: true, reprojection: true },
};

/** Remote config, or the defaults if it is missing or malformed. */
export function parseLimits(input: unknown): Limits {
  const parsed = LimitsSchema.safeParse(input);
  return parsed.success ? parsed.data : DEFAULT_LIMITS;
}

export function scansLeft(limits: TierLimits, usedToday: number): number | null {
  return limits.scans_per_day === null ? null : Math.max(0, limits.scans_per_day - usedToday);
}

export function canScan(limits: TierLimits, usedToday: number): boolean {
  const left = scansLeft(limits, usedToday);
  return left === null || left > 0;
}

/** Whether the recipe at `index` (0-based, in the app's fixed order) is open on this tier. */
export function recipeUnlocked(limits: TierLimits, index: number): boolean {
  return limits.recipes === null || index < limits.recipes;
}
