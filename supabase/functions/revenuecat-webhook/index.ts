// revenuecat-webhook: keeps public.subscriptions in step with RevenueCat, so Pro limits are
// decided on the server. RevenueCat must be configured to send the Authorization header
// "Bearer <REVENUECAT_WEBHOOK_SECRET>", and the app must log in to RevenueCat with the
// Supabase user id as the app user id.
import { adminClient } from '../_shared/clients.ts';
import { env, fail, json } from '../_shared/http.ts';

const GRANTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'PRODUCT_CHANGE',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_EXTENDED',
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  try {
    const sent = req.headers.get('Authorization') ?? '';
    if (!sameSecret(sent, `Bearer ${env('REVENUECAT_WEBHOOK_SECRET')}`))
      return fail('forbidden', 401);

    const event = (await req.json().catch(() => null))?.event;
    const userId: unknown = event?.app_user_id;
    // Anonymous RevenueCat ids are ignored; they are aliased to the user id after sign-in.
    if (typeof userId !== 'string' || !UUID.test(userId)) return json({ ignored: true });

    const expiresMs: unknown = event.expiration_at_ms;
    const expiresAt = typeof expiresMs === 'number' ? new Date(expiresMs).toISOString() : null;
    let tier: 'free' | 'pro' | null = null;
    if (GRANTS.has(event.type)) tier = 'pro';
    else if (event.type === 'EXPIRATION') tier = 'free';
    // CANCELLATION and BILLING_ISSUE keep access until the paid period ends (EXPIRATION).
    if (!tier) return json({ ignored: true });

    const { error } = await adminClient()
      .from('subscriptions')
      .upsert({
        user_id: userId,
        tier,
        expires_at: tier === 'pro' ? expiresAt : null,
        updated_at: new Date().toISOString(),
      });
    // A user deleted before the event arrived fails the foreign key; nothing to update.
    if (error && error.code !== '23503') throw error;
    return json({ ok: true });
  } catch (error) {
    console.error('revenuecat-webhook failed', error instanceof Error ? error.message : error);
    return fail('server_error', 500);
  }
});
