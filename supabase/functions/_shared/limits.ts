import type { SupabaseClient } from '@supabase/supabase-js';

/** Fallback when the remote config row is missing. Mirrors packages/core/src/limits.ts. */
const DEFAULT_SCANS_PER_DAY: Record<'free' | 'pro', number | null> = { free: 2, pro: null };

export type Tier = 'free' | 'pro';

/** Pro only while the subscription row says so and has not expired. */
export async function tierFor(admin: SupabaseClient, userId: string): Promise<Tier> {
  const { data } = await admin
    .from('subscriptions')
    .select('tier, expires_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (!data || data.tier !== 'pro') return 'free';
  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return 'free';
  return 'pro';
}

/** Daily scan limit for a tier from the remote config object; null means unlimited. */
export async function scanLimit(admin: SupabaseClient, tier: Tier): Promise<number | null> {
  const { data } = await admin.from('app_config').select('value').eq('key', 'limits').maybeSingle();
  const value = data?.value?.[tier]?.scans_per_day;
  if (value === null && data?.value?.[tier]) return null;
  return Number.isInteger(value) && value >= 0 ? value : DEFAULT_SCANS_PER_DAY[tier];
}
