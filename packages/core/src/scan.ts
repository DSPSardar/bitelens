import { z } from 'zod';

/**
 * Shape returned by the `scan-meal` Edge Function (spec section 6).
 * The Edge Function keeps an identical copy in `supabase/functions/_shared/scan-schema.ts`
 * because Deno cannot import this package directly; `pnpm check:sync` checks they match.
 */
// <scan-schema>
export const ScanItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  portion_grams: z.number().positive().max(5000),
  // The same portion in home terms ("about 1 cup", "2 pieces"). Shown to the user; grams are not.
  portion_text: z.string().trim().max(60).default(''),
  calories: z.number().min(0).max(10000),
  protein_g: z.number().min(0).max(1000),
  carbs_g: z.number().min(0).max(1000),
  fat_g: z.number().min(0).max(1000),
  confidence: z.number().min(0).max(1),
});

export const ScanResultSchema = z.object({
  items: z.array(ScanItemSchema).max(20),
  total_calories: z.number().min(0),
  notes: z.string().max(500),
});
// </scan-schema>

export type ScanItem = z.infer<typeof ScanItemSchema>;
export type ScanResult = z.infer<typeof ScanResultSchema>;

/** Below this the confirm screen shows "Not sure about this one. Please check." */
export const LOW_CONFIDENCE = 0.5;
export const PORTION_MIN = 0.5;
export const PORTION_MAX = 2;

export const needsCheck = (item: Pick<ScanItem, 'confidence'>): boolean =>
  item.confidence < LOW_CONFIDENCE;

export const totalCalories = (items: readonly Pick<ScanItem, 'calories'>[]): number =>
  Math.round(items.reduce((sum, item) => sum + item.calories, 0));

export type ParsedScan = { ok: true; data: ScanResult } | { ok: false; error: string };

/** Validates a scan response. The total is always recomputed from the items. */
export function parseScanResult(input: unknown): ParsedScan {
  const parsed = ScanResultSchema.safeParse(input);
  if (!parsed.success) {
    const error = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { ok: false, error };
  }
  return { ok: true, data: { ...parsed.data, total_calories: totalCalories(parsed.data.items) } };
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Applies the confirm-screen portion slider (50% to 200%) to an item. */
export function scaleItem(item: ScanItem, factor: number): ScanItem {
  const f = Math.min(PORTION_MAX, Math.max(PORTION_MIN, factor));
  return {
    ...item,
    portion_grams: Math.round(item.portion_grams * f),
    calories: Math.round(item.calories * f),
    protein_g: round1(item.protein_g * f),
    carbs_g: round1(item.carbs_g * f),
    fat_g: round1(item.fat_g * f),
  };
}
