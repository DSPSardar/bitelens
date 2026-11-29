import { z } from 'zod';

// This block is a copy of packages/core/src/scan.ts because Deno cannot import that package.
// `pnpm check:sync` (run in CI) fails if the two copies differ.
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

export type ScanResult = z.infer<typeof ScanResultSchema>;

/**
 * The same shape without numeric or length limits, sent to the model as the required output
 * format. Structured outputs guarantee this shape; the strict schema above then checks ranges.
 */
export const ScanWireSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      portion_grams: z.number(),
      portion_text: z.string(),
      calories: z.number(),
      protein_g: z.number(),
      carbs_g: z.number(),
      fat_g: z.number(),
      confidence: z.number(),
    }),
  ),
  total_calories: z.number(),
  notes: z.string(),
});
