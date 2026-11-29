import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_LIMITS, canScan, type DayPlan, type ScanResult } from '@bitelens/core';
import { todayIso } from '../lib/dates';
import { seedFoods, seedRecipes } from './seedRecipes';
import type { Backend, Goal, MealLog, Profile, Weight } from './types';

/**
 * On-device demo mode, used when no Supabase project is configured. Everything stays in
 * AsyncStorage on this device. It exists so the app can be run and tested end to end before
 * the backend is set up; it is not a production data store.
 */
const KEY = 'bitelens.local.v1';

interface Store {
  profile: Profile | null;
  goals: Goal[];
  weights: Weight[];
  mealLogs: MealLog[];
  dayPlans: Record<string, DayPlan>;
  scans: Record<string, number>;
}

const empty = (): Store => ({
  profile: null,
  goals: [],
  weights: [],
  mealLogs: [],
  dayPlans: {},
  scans: {},
});

async function read(): Promise<Store> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? { ...empty(), ...(JSON.parse(raw) as Partial<Store>) } : empty();
}

// Writes run one at a time, so two saves started together cannot overwrite each other.
let queue: Promise<void> = Promise.resolve();

function update(change: (store: Store) => void): Promise<void> {
  const run = queue.then(async () => {
    const store = await read();
    change(store);
    await AsyncStorage.setItem(KEY, JSON.stringify(store));
  });
  queue = run.catch(() => undefined);
  return run;
}

const id = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Clearly labelled sample so the confirm screen can be tried without the AI backend. */
const SAMPLE_SCAN: ScanResult = {
  items: [
    {
      name: 'Grilled chicken',
      portion_grams: 150,
      portion_text: 'a palm-sized piece',
      calories: 250,
      protein_g: 45,
      carbs_g: 0,
      fat_g: 6,
      confidence: 0.82,
    },
    {
      name: 'Rice',
      portion_grams: 180,
      portion_text: 'about 1 cup',
      calories: 235,
      protein_g: 5,
      carbs_g: 51,
      fat_g: 1,
      confidence: 0.85,
    },
    {
      name: 'Salad with dressing',
      portion_grams: 120,
      portion_text: 'a small bowl',
      calories: 90,
      protein_g: 2,
      carbs_g: 7,
      fat_g: 6,
      confidence: 0.42,
    },
  ],
  total_calories: 575,
  notes: 'Sample result. Real estimates need the backend to be connected.',
};

const listeners = new Set<(userId: string | null) => void>();

export const localBackend: Backend = {
  mode: 'local',
  auth: {
    getUserId: async () => 'local',
    onChange: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    signInEmail: async () => {},
    signUpEmail: async () => ({ needsEmailConfirm: false }),
    signInApple: async () => {},
    signInGoogle: async () => {},
    signOut: async () => {},
    deleteAccount: async () => {
      await AsyncStorage.removeItem(KEY);
    },
  },
  getProfile: async () => (await read()).profile,
  saveProfile: (profile) => update((s) => void (s.profile = profile)),
  listGoals: async () => (await read()).goals,
  saveGoal: (goal) => update((s) => void s.goals.push(goal)),
  listWeights: async () => (await read()).weights.sort((a, b) => a.date.localeCompare(b.date)),
  addWeight: (kg, date) =>
    update((s) => {
      s.weights = s.weights.filter((w) => w.date !== date);
      s.weights.push({ id: id(), kg, date });
    }),
  listRecipes: async () => seedRecipes,
  listFoods: async () => seedFoods,
  listMealLogs: async (date) => (await read()).mealLogs.filter((l) => l.date === date),
  addMealLog: (log) => update((s) => void s.mealLogs.push({ ...log, id: id() })),
  deleteMealLog: (logId) =>
    update((s) => void (s.mealLogs = s.mealLogs.filter((l) => l.id !== logId))),
  listDayPlans: async (from, to) =>
    Object.values((await read()).dayPlans)
      .filter((p) => p.date >= from && p.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date)),
  saveDayPlan: (plan) => update((s) => void (s.dayPlans[plan.date] = plan)),
  getLimits: async () => DEFAULT_LIMITS,
  // Demo mode behaves as the free tier unless EXPO_PUBLIC_DEMO_TIER=pro is set for testing.
  getTier: async () => (process.env.EXPO_PUBLIC_DEMO_TIER === 'pro' ? 'pro' : 'free'),
  getScansUsed: async (date) => (await read()).scans[date] ?? 0,
  scanMeal: async () => {
    const today = todayIso();
    const tier = process.env.EXPO_PUBLIC_DEMO_TIER === 'pro' ? 'pro' : 'free';
    const used = (await read()).scans[today] ?? 0;
    if (!canScan(DEFAULT_LIMITS[tier], used)) return { ok: false, error: 'scan_limit_reached' };
    await update((s) => void (s.scans[today] = used + 1));
    return { ok: true, result: SAMPLE_SCAN, photoPath: null, sample: true };
  },
};
