import { router, useLocalSearchParams } from 'expo-router';
import { applySwap, recentMainIds, swapOptions, type MealType } from '@bitelens/core';
import { useQuery } from '@tanstack/react-query';
import { addDays } from '@bitelens/core';
import { backend } from '@/data/backend';
import {
  toPlannerRecipe,
  useDayPlan,
  useEntitlements,
  usePlanState,
  useRecipes,
  useSaveDayPlan,
} from '@/data/hooks';
import { formatNumber, useT } from '@/i18n';
import { todayIso } from '@/lib/dates';
import { Button, Choice, Loading, Screen, T } from '@/ui/kit';

/** Swap a planned meal for another that still fits the day (spec section 7). */
export default function Swap() {
  const t = useT();
  const today = todayIso();
  const { slot } = useLocalSearchParams<{ slot: MealType }>();
  const { profile, goal } = usePlanState(today);
  const { limits } = useEntitlements();
  const recipes = useRecipes().data ?? [];
  const plan = useDayPlan(
    today,
    goal?.dailyTargetKcal ?? null,
    profile?.vegetarian ?? false,
    limits?.planner ?? false,
  ).data;
  const earlier = useQuery({
    queryKey: ['earlier-plans', today],
    queryFn: () => backend.listDayPlans(addDays(today, -2), addDays(today, -1)),
  });
  const save = useSaveDayPlan();

  if (!plan || !earlier.data || !slot) return <Loading />;
  const options = swapOptions(plan, slot, recipes.map(toPlannerRecipe), {
    vegetarianOnly: profile?.vegetarian ?? false,
    recentMainIds: recentMainIds(earlier.data),
  });
  const title = (id: string | null) => recipes.find((r) => r.slug === id)?.title ?? '';

  return (
    <Screen
      footer={<Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />}
    >
      <T v="title">{t('swap.title', { meal: t(`meal.${slot}`).toLowerCase() })}</T>
      <T muted>{t('swap.body')}</T>
      {options.length === 0 ? <T muted>{t('swap.none')}</T> : null}
      {options.map((option) => (
        <Choice
          key={option.recipeId}
          label={title(option.recipeId)}
          hint={t('today.plannedLine', {
            kcal: formatNumber(option.kcal),
            portion: option.portion,
          })}
          selected={false}
          onPress={() => save.mutate(applySwap(plan, option), { onSuccess: () => router.back() })}
        />
      ))}
    </Screen>
  );
}
