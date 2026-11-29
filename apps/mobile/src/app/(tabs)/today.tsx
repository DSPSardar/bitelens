import { Ionicons } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { MEAL_TYPES, scansLeft, type MealType, type PlannedMeal } from '@bitelens/core';
import {
  useDayPlan,
  useDeleteMealLog,
  useEntitlements,
  useLogMeal,
  useMealLogs,
  usePlanState,
  useRecipes,
  useScansUsed,
} from '@/data/hooks';
import type { MealLog, Recipe } from '@/data/types';
import { formatNumber, useT } from '@/i18n';
import { confirmAction } from '@/lib/confirm';
import { todayIso } from '@/lib/dates';
import { ProjectionCard } from '@/ui/ProjectionCard';
import { Ring } from '@/ui/charts';
import { Button, Card, Loading, Row, Screen, T, Tag } from '@/ui/kit';
import { TOUCH, radius, space, useColors } from '@/ui/theme';

export default function Today() {
  const t = useT();
  const c = useColors();
  const today = todayIso();
  const { loading, profile, goal, projection } = usePlanState(today);
  const { limits } = useEntitlements();
  const logs = useMealLogs(today);
  const recipes = useRecipes();
  const scansUsed = useScansUsed(today);
  const target = profile?.mode === 'lose' && goal ? goal.dailyTargetKcal : null;
  const plan =
    useDayPlan(today, target, profile?.vegetarian ?? false, limits?.planner ?? false).data ?? null;
  const logMeal = useLogMeal();
  const deleteLog = useDeleteMealLog();

  if (loading) return <Loading />;
  if (!profile) return <Redirect href="/" />;

  const eaten = (logs.data ?? []).reduce((sum, log) => sum + log.totalKcal, 0);
  const left = target === null ? null : target - eaten;
  const remainingScans = limits ? scansLeft(limits, scansUsed.data ?? 0) : null;
  const bySlug = new Map((recipes.data ?? []).map((r) => [r.slug, r]));
  const logsFor = (slot: MealType) => (logs.data ?? []).filter((log) => log.slot === slot);
  const unslotted = (logs.data ?? []).filter((log) => !log.slot);

  const eatPlanned = (meal: PlannedMeal, recipe: Recipe) =>
    logMeal.mutate({
      plan,
      recipes: recipes.data ?? [],
      log: {
        date: today,
        source: 'recipe',
        slot: meal.slot,
        items: [{ name: recipe.title, calories: meal.kcal }],
        totalKcal: meal.kcal,
        photoPath: null,
      },
    });

  const confirmDelete = (log: MealLog) =>
    confirmAction({
      title: t('today.removeTitle'),
      body: log.items.map((i) => i.name).join(', '),
      confirmLabel: t('common.remove'),
      cancelLabel: t('common.cancel'),
      onConfirm: () => deleteLog.mutate(log.id),
    });

  return (
    <Screen>
      <T v="title">{t('today.title')}</T>

      <View style={{ paddingVertical: space.md }}>
        {left === null ? (
          <Ring eaten={0} target={1} label={formatNumber(eaten)} sub={t('today.eatenToday')} />
        ) : (
          <Ring
            eaten={eaten}
            target={target ?? 0}
            label={formatNumber(Math.abs(left))}
            sub={left >= 0 ? t('today.left') : t('today.over')}
          />
        )}
        {target !== null ? (
          <T v="caption" muted center style={{ marginTop: space.sm }}>
            {t('today.ofTarget', { eaten: formatNumber(eaten), target: formatNumber(target) })}
          </T>
        ) : null}
      </View>

      <Pressable
        testID="scan-button"
        accessibilityRole="button"
        accessibilityLabel={t('today.scan')}
        onPress={() => router.push('/scan')}
        style={({ pressed }) => ({
          backgroundColor: c.accent,
          borderRadius: radius.lg,
          minHeight: 76,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.sm,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Ionicons name="camera" size={30} color={c.onAccent} />
        <T v="heading" color={c.onAccent}>
          {t('today.scan')}
        </T>
      </Pressable>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="caption" muted>
          {remainingScans === null
            ? t('today.scansUnlimited')
            : t('today.scansLeft', { count: remainingScans })}
        </T>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/log-manual')}
          style={{ minHeight: TOUCH, justifyContent: 'center' }}
        >
          <T v="label" color={c.accent} testID="manual-button">
            {t('today.manual')}
          </T>
        </Pressable>
      </Row>

      {projection && goal ? (
        <ProjectionCard projection={projection} goalKg={goal.goalKg} unit={profile.weightUnit} />
      ) : null}

      <T v="heading" style={{ marginTop: space.sm }}>
        {t('today.meals')}
      </T>
      {MEAL_TYPES.map((slot) => {
        const planned = plan?.meals.find((m) => m.slot === slot);
        const recipe = planned?.recipeId ? bySlug.get(planned.recipeId) : undefined;
        const logged = logsFor(slot);
        return (
          <Card key={slot} testID={`meal-${slot}`}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="label" muted>
                {t(`meal.${slot}`)}
              </T>
              {logged.length > 0 ? <Tag label={t('today.logged')} /> : null}
            </Row>
            {logged.map((log) => (
              <LogRow key={log.id} log={log} onRemove={() => confirmDelete(log)} />
            ))}
            {logged.length === 0 && planned && recipe ? (
              <>
                <Pressable
                  accessibilityRole="link"
                  onPress={() => router.push(`/recipe/${recipe.slug}`)}
                  style={{ minHeight: TOUCH, justifyContent: 'center' }}
                >
                  <T v="heading">{recipe.title}</T>
                  <T v="caption" muted>
                    {t('today.plannedLine', {
                      kcal: formatNumber(planned.kcal),
                      portion: planned.portion,
                    })}
                  </T>
                </Pressable>
                <Row>
                  <View style={{ flex: 1 }}>
                    <Button
                      kind="secondary"
                      label={t('today.ate')}
                      onPress={() => eatPlanned(planned, recipe)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      kind="ghost"
                      label={t('today.swap')}
                      onPress={() => router.push(`/swap?slot=${slot}`)}
                    />
                  </View>
                </Row>
              </>
            ) : null}
            {logged.length === 0 && !recipe ? <T muted>{t('today.nothingYet')}</T> : null}
          </Card>
        );
      })}
      {unslotted.length > 0 ? (
        <Card>
          <T v="label" muted>
            {t('today.other')}
          </T>
          {unslotted.map((log) => (
            <LogRow key={log.id} log={log} onRemove={() => confirmDelete(log)} />
          ))}
        </Card>
      ) : null}

      {limits && !limits.planner && target !== null ? (
        <Card soft>
          <T v="label">{t('today.plannerUpsellTitle')}</T>
          <T v="caption" muted>
            {t('today.plannerUpsellBody')}
          </T>
          <Button
            kind="secondary"
            label={t('today.seePro')}
            onPress={() => router.push('/paywall?from=planner')}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

function LogRow({ log, onRemove }: { log: MealLog; onRemove: () => void }) {
  const t = useT();
  const c = useColors();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <T v="label" style={{ fontSize: 17 }}>
          {log.items.map((i) => i.name).join(', ') || t('today.meal')}
        </T>
        <T v="caption" muted>
          {formatNumber(log.totalKcal)} {t('common.kcal')}
          {log.source === 'scan' ? ` · ${t('common.estimate')}` : ''}
        </T>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.remove')}
        onPress={onRemove}
        style={{
          minWidth: TOUCH,
          minHeight: TOUCH,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="close" size={22} color={c.muted} />
      </Pressable>
    </Row>
  );
}
