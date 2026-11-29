// scan-meal: photo in the private bucket -> Anthropic vision -> validated JSON.
// The Anthropic key lives only in this function's secrets; it never ships in the app.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { encodeBase64 } from 'jsr:@std/encoding@^1/base64';
import { encodeHex } from 'jsr:@std/encoding@^1/hex';
import { adminClient, userFrom } from '../_shared/clients.ts';
import { corsHeaders, env, fail, json } from '../_shared/http.ts';
import { scanLimit, tierFor } from '../_shared/limits.ts';
import { type ScanResult, ScanResultSchema, ScanWireSchema } from '../_shared/scan-schema.ts';
import { SCAN_SYSTEM_PROMPT, SCAN_USER_TEXT } from './prompt.ts';

const BUCKET = 'meal-photos';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** One model call. Returns null when the output is unusable, so the caller can retry. */
async function estimate(client: Anthropic, imageBase64: string): Promise<ScanResult | null> {
  const response = await client.messages.parse({
    // The model comes from configuration, never from code (spec section 3).
    model: env('ANTHROPIC_MODEL'),
    max_tokens: 16000,
    system: [{ type: 'text', text: SCAN_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: 'image/jpeg', data: imageBase64 },
          },
          { type: 'text', text: SCAN_USER_TEXT },
        ],
      },
    ],
    output_config: { format: zodOutputFormat(ScanWireSchema) },
  });
  if (response.stop_reason !== 'end_turn' || !response.parsed_output) return null;

  const checked = ScanResultSchema.safeParse(response.parsed_output);
  if (!checked.success) return null;
  const total = Math.round(checked.data.items.reduce((sum, item) => sum + item.calories, 0));
  return { ...checked.data, total_calories: total };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('method_not_allowed', 405);

  try {
    const admin = adminClient();
    const user = await userFrom(req, admin);
    if (!user) return fail('not_signed_in', 401);

    const body = await req.json().catch(() => null);
    const photoPath = typeof body?.photo_path === 'string' ? body.photo_path : '';
    // A user may only scan photos in their own folder.
    if (!photoPath.startsWith(`${user.id}/`) || photoPath.includes('..')) {
      return fail('bad_photo_path', 400);
    }

    const { data: file, error: downloadError } = await admin.storage
      .from(BUCKET)
      .download(photoPath);
    if (downloadError || !file) return fail('photo_not_found', 404);
    if (file.size > MAX_IMAGE_BYTES) return fail('photo_too_large', 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const imageHash = encodeHex(await crypto.subtle.digest('SHA-256', bytes));

    // Cost control 1: the same photo is never sent to the model twice.
    const { data: cached } = await admin
      .from('scan_cache')
      .select('result')
      .eq('user_id', user.id)
      .eq('image_hash', imageHash)
      .maybeSingle();
    if (cached) return json({ ...cached.result, cached: true });

    // Cost control 2: per-user daily limit, enforced here and not only in the app.
    const limit = await scanLimit(admin, await tierFor(admin, user.id));
    const { data: allowed, error: usageError } = await admin.rpc('take_scan', {
      p_user: user.id,
      p_limit: limit,
    });
    if (usageError) throw usageError;
    if (!allowed) return fail('scan_limit_reached', 429);

    const anthropic = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY') });
    const imageBase64 = encodeBase64(bytes);
    let result: ScanResult | null = null;
    try {
      // Validate, and retry once if validation fails (spec section 6).
      result = (await estimate(anthropic, imageBase64)) ?? (await estimate(anthropic, imageBase64));
    } catch (error) {
      await admin.rpc('refund_scan', { p_user: user.id });
      if (error instanceof Anthropic.RateLimitError) return fail('busy_try_again', 503);
      if (error instanceof Anthropic.APIError) {
        console.error('anthropic error', error.status, error.message);
        return fail('scan_failed', 502);
      }
      throw error;
    }
    if (!result) {
      await admin.rpc('refund_scan', { p_user: user.id });
      return fail('scan_failed', 502);
    }

    await admin.from('scan_cache').upsert({ user_id: user.id, image_hash: imageHash, result });
    return json({ ...result, cached: false });
  } catch (error) {
    console.error('scan-meal failed', error instanceof Error ? error.message : error);
    return fail('server_error', 500);
  }
});
