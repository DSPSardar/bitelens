import {
  addDays,
  createPlan,
  markEaten,
  planDay,
  recentMainIds,
  replaceWithLog,
  reproject,
  type DayPlan,
  type IsoDate,
  type MealType,
  type PlannerRecipe,
  type Projection,
} from '@bitelens/core';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSession } from '../state/session';
import { backend } from './backend';
import type { Goal, NewMealLog, Profile, Recipe } from './types';

// Server data lives in TanStack Query. Keys include the user id so one account never sees
// another's cached data after switching.
function useKey(name: string, ...rest: unknown[]): unknown[] {
  return [useSession((s) => s.userId), name, ...rest];
}
const enabled = (userId: string | null): boolean => userId !== null;

export const useProfile = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: useKey('profile'),
    queryFn: () => backend.getProfile(),
    enabled: enabled(userId),
  });
};
export const useGoals = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: useKey('goals'),
    queryFn: () => backend.listGoals(),
    enabled: enabled(userId),
  });
};
export const useWeights = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: useKey('weights'),
    queryFn: () => backend.listWeights(),
    enabled: enabled(userId),
  });
};
export const useMealLogs = (date: IsoDate) => {
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: useKey('logs', date),
    queryFn: () => backend.listMealLogs(date),
    enabled: enabled(userId),
  });
};
export const useTier = () => {
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: useKey('tier'),
    queryFn: () => backend.getTier(),
    enabled: enabled(userId),
  });
};
export const useScansUsed = (date: IsoDate) => {
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: useKey('scans', date),
    queryFn: () => backend.getScansUsed(date),
    enabled: enabled(userId),
  });
};
// Public data: same for everyone, changes rarely.
export const useRecipes = () =>
  useQuery({
    queryKey: ['recipes'],
    queryFn: () => backend.listRecipes(),
    staleTime: 60 * 60 * 1000,
  });
export const useFoods = () =>
  useQuery({ queryKey: ['foods'], queryFn: () => backend.listFoods(), staleTime: 60 * 60 * 1000 });
export const useLimits = () =>
  useQuery({ queryKey: ['limits'], queryFn: () => backend.getLimits(), staleTime: 10 * 60 * 1000 });

/** Limits for the signed-in user's tier. Falls back to the free tier while loading. */
export function useEntitlements() {
  const tier = useTier().data ?? 'free';
  const limits = useLimits().data;
  return { tier, limits: limits ? limits[tier] : null };
}

export const toPlannerRecipe = (r: Recipe): PlannerRecipe => ({
  id: r.slug,
  mealType: r.mealType,
  kcal: r.nutrition.kcal,
  vegetarian: r.tags.includes('vegetarian'),
});

/** Goal-date projection for a goal: formula on the free tier, real trend on Pro. */
export function projectionFor(
  profile: Profile,
  goal: Goal,
  weights: { kg: number; date: IsoDate }[],
  today: IsoDate,
  useTrend: boolean,
): Projection | null {
  const built = createPlan(
    {
      sex: profile.sex,
      birthDate: profile.birthDate,
      heightCm: profile.heightCm,
      weightKg: goal.startKg,
      goalKg: goal.goalKg,
      activity: profile.activity,
      deficit: profile.deficit,
      pregnantOrBreastfeeding: profile.pregnantOrBreastfeeding,
      medicalConditions: profile.medicalConditions,
      doctorAcknowledged: profile.doctorAcknowledged,
    },
    goal.createdOn,
  );
  if (!built.ok) return null;
  const since = weights.filter((w) => w.date >= goal.createdOn && w.date <= today);
  // Without Pro, only the latest weight is used, which keeps the formula rate.
  const used = useTrend ? since : since.slice(-1);
  return reproject(built.plan, used, today);
}

/** Everything the Today and Progress screens need about the current plan. */
export function usePlanState(today: IsoDate) {
  const profile = useProfile();
  const goals = useGoals();
  const weights = useWeights();
  const { limits } = useEntitlements();
  const goal = goals.data?.[goals.data.length - 1] ?? null;
  const loading = profile.isLoading || goals.isLoading || weights.isLoading;
  const projection =
    profile.data && goal && profile.data.mode === 'lose'
      ? projectionFor(profile.data, goal, weights.data ?? [], today, limits?.reprojection ?? false)
      : null;
  return { loading, profile: profile.data ?? null, goal, weights: weights.data ?? [], projection };
}

/** Today's plan (Pro). Created on first use and saved, so it stays the same all day. */
export function useDayPlan(
  date: IsoDate,
  targetKcal: number | null,
  vegetarianOnly: boolean,
  allowed: boolean,
) {
  const recipes = useRecipes().data;
  const userId = useSession((s) => s.userId);
  return useQuery({
    queryKey: useKey('plan', date, targetKcal, vegetarianOnly),
    enabled: enabled(userId) && allowed && !!recipes && !!targetKcal,
    queryFn: async (): Promise<DayPlan | null> => {
      const plans = await backend.listDayPlans(addDays(date, -2), date);
      const existing = plans.find((p) => p.date === date);
      if (existing && existing.targetKcal === targetKcal) return existing;
      const fresh = planDay({
        date,
        targetKcal: targetKcal as number,
        recipes: (recipes as Recipe[]).map(toPlannerRecipe),
        vegetarianOnly,
        recentMainIds: recentMainIds(plans.filter((p) => p.date < date)),
      });
      if (fresh) await backend.saveDayPlan(fresh);
      return fresh;
    },
  });
}

function refresh(client: QueryClient, ...names: string[]): Promise<unknown> {
  return Promise.all(
    names.map((name) => client.invalidateQueries({ predicate: (q) => q.queryKey[1] === name })),
  );
}

export function useAddWeight() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ kg, date }: { kg: number; date: IsoDate }) => backend.addWeight(kg, date),
    onSuccess: () => refresh(client, 'weights'),
  });
}

export function useSaveProfile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (profile: Profile) => backend.saveProfile(profile),
    onSuccess: () => refresh(client, 'profile'),
  });
}

export function useSaveGoal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (goal: Goal) => backend.saveGoal(goal),
    onSuccess: () => refresh(client, 'goals', 'plan'),
  });
}

export function useSaveDayPlan() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (plan: DayPlan) => backend.saveDayPlan(plan),
    onSuccess: () => refresh(client, 'plan'),
  });
}

export function useDeleteMealLog() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => backend.deleteMealLog(id),
    onSuccess: () => refresh(client, 'logs'),
  });
}

/**
 * Logs a meal. When it takes a slot in today's plan, the plan is updated: a planned recipe is
 * marked eaten; a scanned or manual meal replaces the planned one and the remaining meals
 * are recalculated (spec section 7).
 */
export function useLogMeal() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      log,
      plan,
      recipes,
    }: {
      log: NewMealLog;
      plan: DayPlan | null;
      recipes: Recipe[];
    }) => {
      await backend.addMealLog(log);
      const slot: MealType | null = log.slot;
      if (!plan || !slot || plan.date !== log.date) return;
      const meal = plan.meals.find((m) => m.slot === slot);
      if (!meal || meal.eaten) return;
      const next =
        // The planned recipe at its planned portion is simply ticked off.
        log.source === 'recipe' && Math.abs(log.totalKcal - meal.kcal) <= 1
          ? markEaten(plan, slot)
          : replaceWithLog(plan, slot, log.totalKcal, recipes.map(toPlannerRecipe));
      await backend.saveDayPlan(next);
    },
    onSuccess: () => refresh(client, 'logs', 'plan', 'scans'),
  });
}
