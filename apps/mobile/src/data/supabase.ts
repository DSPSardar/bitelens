import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import {
  parseLimits,
  parseScanResult,
  type DayPlan,
  type MealType,
  type Tier,
  type KitchenMeasure,
} from '@bitelens/core';
import { compressPhoto } from '../lib/image';
import type { Backend, Goal, MealLog, Profile, Recipe, ScanOutcome } from './types';

const BUCKET = 'meal-photos';
const day = (timestamp: string): string => timestamp.slice(0, 10);
/** Noon UTC keeps a calendar date on the same day in every time zone the app targets. */
const atNoon = (date: string): string => `${date}T12:00:00Z`;

interface MeasuredRow {
  name: string;
  measure_one: string;
  measure_many: string;
  measure_grams: number;
}

function measureOf(row: Omit<MeasuredRow, 'name'> | null): KitchenMeasure {
  return {
    one: row?.measure_one ?? 'piece',
    many: row?.measure_many ?? 'pieces',
    grams: Number(row?.measure_grams ?? 100),
  };
}

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export function createSupabaseBackend(url: string, anonKey: string): Backend {
  // Only the public URL and anon key are in the app. RLS protects every table.
  const db: SupabaseClient = createClient(url, anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });

  async function uid(): Promise<string> {
    const { data } = await db.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new Error('not_signed_in');
    return id;
  }

  return {
    mode: 'supabase',
    auth: {
      getUserId: async () => (await db.auth.getSession()).data.session?.user.id ?? null,
      onChange: (listener) => {
        const { data } = db.auth.onAuthStateChange((_event, session) =>
          listener(session?.user.id ?? null),
        );
        return () => data.subscription.unsubscribe();
      },
      signInEmail: async (email, password) =>
        fail((await db.auth.signInWithPassword({ email, password })).error),
      signUpEmail: async (email, password) => {
        const { data, error } = await db.auth.signUp({ email, password });
        fail(error);
        return { needsEmailConfirm: !data.session };
      },
      signInApple: async () => {
        const credential = await AppleAuthentication.signInAsync({
          requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
        });
        if (!credential.identityToken) throw new Error('apple_no_token');
        fail(
          (await db.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken }))
            .error,
        );
      },
      signInGoogle: async () => {
        const redirectTo = Linking.createURL('auth-callback');
        const { data, error } = await db.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo, skipBrowserRedirect: true },
        });
        fail(error);
        if (!data.url) throw new Error('google_no_url');
        const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
        if (result.type !== 'success') return; // the user closed the browser
        const code = new URL(result.url).searchParams.get('code');
        if (!code) throw new Error('google_no_code');
        fail((await db.auth.exchangeCodeForSession(code)).error);
      },
      signOut: async () => fail((await db.auth.signOut()).error),
      deleteAccount: async () => {
        const { error } = await db.functions.invoke('delete-account', { method: 'POST' });
        if (error) throw new Error(error.message);
        await db.auth.signOut({ scope: 'local' });
      },
    },

    getProfile: async () => {
      const { data, error } = await db
        .from('profiles')
        .select('*')
        .eq('id', await uid())
        .maybeSingle();
      fail(error);
      if (!data || !data.sex || !data.birth_date) return null;
      return {
        sex: data.sex,
        birthDate: data.birth_date,
        heightCm: Number(data.height_cm),
        activity: data.activity_level,
        deficit: data.deficit_level,
        pregnantOrBreastfeeding: data.pregnant_or_breastfeeding,
        medicalConditions: data.medical_conditions,
        doctorAcknowledged: !!data.doctor_acknowledged_at,
        mode: data.mode,
        vegetarian: data.vegetarian,
        weightUnit: data.weight_unit,
        heightUnit: data.height_unit,
        locale: data.locale,
      } satisfies Profile;
    },
    saveProfile: async (p) => {
      const { error } = await db.from('profiles').upsert({
        id: await uid(),
        sex: p.sex,
        birth_date: p.birthDate,
        height_cm: p.heightCm,
        activity_level: p.activity,
        deficit_level: p.deficit,
        pregnant_or_breastfeeding: p.pregnantOrBreastfeeding,
        medical_conditions: p.medicalConditions,
        doctor_acknowledged_at: p.doctorAcknowledged ? new Date().toISOString() : null,
        mode: p.mode,
        vegetarian: p.vegetarian,
        weight_unit: p.weightUnit,
        height_unit: p.heightUnit,
        locale: p.locale,
      });
      fail(error);
    },

    listGoals: async () => {
      const { data, error } = await db.from('goals').select('*').order('created_at');
      fail(error);
      return (data ?? []).map((g): Goal => ({
        startKg: Number(g.start_kg),
        goalKg: Number(g.goal_kg),
        dailyTargetKcal: g.daily_target_kcal,
        createdOn: day(g.created_at),
      }));
    },
    saveGoal: async (g) => {
      const { error } = await db.from('goals').insert({
        start_kg: g.startKg,
        goal_kg: g.goalKg,
        daily_target_kcal: g.dailyTargetKcal,
        created_at: atNoon(g.createdOn),
      });
      fail(error);
    },

    listWeights: async () => {
      const { data, error } = await db
        .from('weights')
        .select('id, kg, measured_at')
        .order('measured_at');
      fail(error);
      return (data ?? []).map((w) => ({ id: w.id, kg: Number(w.kg), date: day(w.measured_at) }));
    },
    addWeight: async (kg, date) => {
      // One weigh-in per day: a second entry for the same day replaces the first.
      const user = await uid();
      fail(
        (await db.from('weights').delete().eq('user_id', user).eq('measured_at', atNoon(date)))
          .error,
      );
      fail((await db.from('weights').insert({ kg, measured_at: atNoon(date) })).error);
    },

    listRecipes: async () => {
      const [recipes, nutrition] = await Promise.all([
        db
          .from('recipes')
          .select(
            '*, recipe_ingredients(grams, ingredients(name, measure_one, measure_many, measure_grams))',
          )
          .order('sort_order'),
        db.from('recipe_nutrition').select('*'),
      ]);
      fail(recipes.error);
      fail(nutrition.error);
      const byId = new Map((nutrition.data ?? []).map((n) => [n.recipe_id, n]));
      return (recipes.data ?? []).map((r): Recipe => {
        const n = byId.get(r.id);
        return {
          slug: r.slug,
          title: r.title,
          mealType: r.meal_type,
          servings: r.servings,
          prepMinutes: r.prep_minutes,
          steps: r.steps,
          tags: r.tags,
          reviewed: r.reviewed,
          imageUrl: r.image_url,
          sortOrder: r.sort_order,
          nutrition: {
            kcal: Number(n?.kcal ?? 0),
            protein_g: Number(n?.protein_g ?? 0),
            carbs_g: Number(n?.carbs_g ?? 0),
            fat_g: Number(n?.fat_g ?? 0),
            fibre_g: Number(n?.fibre_g ?? 0),
          },
          ingredients: (r.recipe_ingredients ?? []).map(
            (line: { grams: number; ingredients: MeasuredRow | null }) => ({
              name: line.ingredients?.name ?? '',
              grams: Number(line.grams),
              measure: measureOf(line.ingredients),
            }),
          ),
        };
      });
    },
    listFoods: async () => {
      const { data, error } = await db
        .from('ingredients')
        .select(
          'slug, name, kcal, protein_g, carbs_g, fat_g, fibre_g, measure_one, measure_many, measure_grams',
        )
        .order('name');
      fail(error);
      return (data ?? []).map((i) => ({
        slug: i.slug,
        name: i.name,
        nutrition: {
          kcal: Number(i.kcal),
          protein_g: Number(i.protein_g),
          carbs_g: Number(i.carbs_g),
          fat_g: Number(i.fat_g),
          fibre_g: Number(i.fibre_g),
        },
        measure: measureOf(i),
      }));
    },

    listMealLogs: async (date) => {
      const { data, error } = await db
        .from('meal_logs')
        .select('*')
        .gte('eaten_at', `${date}T00:00:00Z`)
        .lte('eaten_at', `${date}T23:59:59Z`)
        .order('created_at');
      fail(error);
      return (data ?? []).map((l): MealLog => ({
        id: l.id,
        date: day(l.eaten_at),
        source: l.source,
        slot: l.slot as MealType | null,
        items: l.items,
        totalKcal: l.total_kcal,
        photoPath: l.photo_path,
      }));
    },
    addMealLog: async (log) => {
      const { error } = await db.from('meal_logs').insert({
        eaten_at: atNoon(log.date),
        source: log.source,
        slot: log.slot,
        items: log.items,
        total_kcal: log.totalKcal,
        photo_path: log.photoPath,
      });
      fail(error);
    },
    deleteMealLog: async (id) => fail((await db.from('meal_logs').delete().eq('id', id)).error),

    listDayPlans: async (from, to) => {
      const { data, error } = await db
        .from('day_plans')
        .select('meals')
        .gte('date', from)
        .lte('date', to)
        .order('date');
      fail(error);
      return (data ?? []).map((row) => row.meals as DayPlan);
    },
    saveDayPlan: async (plan) => {
      const { error } = await db
        .from('day_plans')
        .upsert({ user_id: await uid(), date: plan.date, meals: plan });
      fail(error);
    },

    getLimits: async () => {
      const { data } = await db
        .from('app_config')
        .select('value')
        .eq('key', 'limits')
        .maybeSingle();
      return parseLimits(data?.value);
    },
    getTier: async (): Promise<Tier> => {
      const { data } = await db.from('subscriptions').select('tier, expires_at').maybeSingle();
      if (!data || data.tier !== 'pro') return 'free';
      return data.expires_at && new Date(data.expires_at).getTime() < Date.now() ? 'free' : 'pro';
    },
    getScansUsed: async (date) => {
      const { data } = await db.from('scan_usage').select('count').eq('date', date).maybeSingle();
      return data?.count ?? 0;
    },

    scanMeal: async (photo): Promise<ScanOutcome> => {
      let user: string;
      try {
        user = await uid();
      } catch {
        return { ok: false, error: 'not_signed_in' };
      }
      const uri = await compressPhoto(photo);
      const bytes = await (await fetch(uri)).arrayBuffer();
      const photoPath = `${user}/${Date.now()}.jpg`;
      const upload = await db.storage
        .from(BUCKET)
        .upload(photoPath, bytes, { contentType: 'image/jpeg' });
      if (upload.error) return { ok: false, error: 'scan_failed' };

      const { data, error } = await db.functions.invoke('scan-meal', {
        body: { photo_path: photoPath },
      });
      if (error) {
        const context = (error as { context?: Response }).context;
        const code = context
          ? ((await context.json().catch(() => null)) as { error?: string } | null)?.error
          : null;
        if (code === 'scan_limit_reached' || code === 'busy_try_again')
          return { ok: false, error: code };
        return { ok: false, error: 'scan_failed' };
      }
      // Validate again on the device: never trust the shape blindly.
      const parsed = parseScanResult({
        items: data?.items,
        total_calories: data?.total_calories,
        notes: data?.notes,
      });
      return parsed.ok
        ? { ok: true, result: parsed.data, photoPath, sample: false }
        : { ok: false, error: 'scan_failed' };
    },
  };
}
