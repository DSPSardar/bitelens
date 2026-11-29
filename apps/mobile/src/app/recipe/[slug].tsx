import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { kitchenAmount, recipeUnlocked } from '@bitelens/core';
import { useDayPlan, useEntitlements, useLogMeal, usePlanState, useRecipes } from '@/data/hooks';
import { formatNumber, useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { todayIso } from '@/lib/dates';
import { PhotoSlot } from '@/ui/PhotoSlot';
import { Button, Card, Loading, ProgressBar, Row, Screen, T, Tag } from '@/ui/kit';
import { space } from '@/ui/theme';

export default function RecipeDetail() {
  const t = useT();
  const today = todayIso();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const recipes = useRecipes();
  const { limits } = useEntitlements();
  const { profile, goal } = usePlanState(today);
  const plan =
    useDayPlan(
      today,
      goal?.dailyTargetKcal ?? null,
      profile?.vegetarian ?? false,
      limits?.planner ?? false,
    ).data ?? null;
  const logMeal = useLogMeal();
  /** Null = overview; a number = that step in cooking mode. */
  const [step, setStep] = useState<number | null>(null);
  const recipe = recipes.data?.find((r) => r.slug === slug);

  useEffect(() => {
    if (recipe) track('recipe_viewed', { recipe: recipe.slug });
  }, [recipe]);

  if (recipes.isLoading) return <Loading />;
  if (!recipe) return <Redirect href="/(tabs)/recipes" />;
  if (limits && !recipeUnlocked(limits, recipe.sortOrder))
    return <Redirect href="/paywall?from=recipes" />;

  const planned = plan?.meals.find((m) => m.recipeId === recipe.slug && !m.eaten);
  const kcal = planned?.kcal ?? recipe.nutrition.kcal;
  const ate = () =>
    logMeal.mutate(
      {
        plan,
        recipes: recipes.data ?? [],
        log: {
          date: today,
          source: 'recipe',
          slot: recipe.mealType,
          items: [
            {
              name: recipe.title,
              calories: kcal,
              protein_g: recipe.nutrition.protein_g,
              carbs_g: recipe.nutrition.carbs_g,
              fat_g: recipe.nutrition.fat_g,
            },
          ],
          totalKcal: kcal,
          photoPath: null,
        },
      },
      { onSuccess: () => router.replace('/(tabs)/today') },
    );

  // ---------------------------------------------------------------- cooking mode
  if (step !== null) {
    const last = step === recipe.steps.length - 1;
    return (
      <Screen
        footer={
          <>
            <Button
              testID="cook-next"
              label={last ? t('recipe.done') : t('recipe.next')}
              onPress={() => (last ? setStep(null) : setStep(step + 1))}
            />
            <Button
              kind="ghost"
              label={step === 0 ? t('recipe.exitCooking') : t('common.back')}
              onPress={() => setStep(step === 0 ? null : step - 1)}
            />
          </>
        }
      >
        <ProgressBar value={(step + 1) / recipe.steps.length} />
        <T v="label" muted>
          {t('recipe.stepOf', { current: step + 1, total: recipe.steps.length })}
        </T>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <T v="title" style={{ fontSize: 28, lineHeight: 38 }} testID="cook-step">
            {recipe.steps[step]}
          </T>
        </View>
      </Screen>
    );
  }

  // ---------------------------------------------------------------- overview
  const n = recipe.nutrition;
  return (
    <Screen
      footer={
        <>
          <Button
            testID="start-cooking"
            label={t('recipe.startCooking')}
            onPress={() => setStep(0)}
          />
          <Button
            testID="recipe-ate"
            kind="secondary"
            label={t('recipe.ate', { kcal: formatNumber(kcal) })}
            loading={logMeal.isPending}
            onPress={ate}
          />
          <Button kind="ghost" label={t('common.back')} onPress={() => router.back()} />
        </>
      }
    >
      <PhotoSlot uri={recipe.imageUrl} label={recipe.title} height={220} />
      <T v="title">{recipe.title}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {recipe.reviewed ? <Tag label={t('recipes.reviewed')} /> : null}
        <Tag tone="neutral" label={t(`meal.${recipe.mealType}`)} />
        <Tag tone="neutral" label={t('recipe.minutes', { minutes: recipe.prepMinutes })} />
        <Tag tone="neutral" label={t('recipe.servings', { count: recipe.servings })} />
      </Row>

      <Card>
        <T v="label" muted>
          {t('recipe.perServing')}
        </T>
        <Row style={{ alignItems: 'baseline' }}>
          <T v="display">{formatNumber(n.kcal)}</T>
          <T muted>{t('common.kcal')}</T>
        </Row>
        <T muted>
          {t('recipe.macros', {
            protein: n.protein_g,
            carbs: n.carbs_g,
            fat: n.fat_g,
            fibre: n.fibre_g,
          })}
        </T>
        <T v="caption" muted>
          {t('recipe.computed')}
        </T>
      </Card>

      <T v="heading">{t('recipe.ingredients')}</T>
      <Card>
        <T v="caption" muted>
          {t('recipe.ingredientsFor', { count: recipe.servings })}
        </T>
        {recipe.ingredients.map((line) => (
          <Row key={line.name} style={{ justifyContent: 'space-between' }}>
            <T style={{ flex: 1 }}>{line.name}</T>
            <T muted>{kitchenAmount(line.grams, line.measure)}</T>
          </Row>
        ))}
      </Card>

      <T v="heading">{t('recipe.steps')}</T>
      <View style={{ gap: space.sm }}>
        {recipe.steps.map((text, index) => (
          <Row key={index} style={{ alignItems: 'flex-start' }}>
            <T v="label" muted style={{ width: 24 }}>
              {index + 1}
            </T>
            <T style={{ flex: 1 }}>{text}</T>
          </Row>
        ))}
      </View>
    </Screen>
  );
}
