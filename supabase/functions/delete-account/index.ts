// delete-account: removes the signed-in user's photos, then the auth user. Every table
// references auth.users with ON DELETE CASCADE, so all of the user's rows go with it.
import { adminClient, userFrom } from '../_shared/clients.ts';
import { corsHeaders, fail, json } from '../_shared/http.ts';

const BUCKET = 'meal-photos';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return fail('method_not_allowed', 405);

  try {
    const admin = adminClient();
    const user = await userFrom(req, admin);
    if (!user) return fail('not_signed_in', 401);

    // Photos first: if this fails the account still exists and the user can retry.
    for (;;) {
      const { data: files, error } = await admin.storage.from(BUCKET).list(user.id, { limit: 100 });
      if (error) throw error;
      if (!files || files.length === 0) break;
      const { error: removeError } = await admin.storage
        .from(BUCKET)
        .remove(files.map((f) => `${user.id}/${f.name}`));
      if (removeError) throw removeError;
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) throw deleteError;
    return json({ deleted: true });
  } catch (error) {
    console.error('delete-account failed', error instanceof Error ? error.message : error);
    return fail('server_error', 500);
  }
});
