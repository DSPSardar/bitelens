import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { MEAL_TYPES, recipeUnlocked, type MealType } from '@bitelens/core';
import { useEntitlements, useRecipes } from '@/data/hooks';
import { formatNumber, useT } from '@/i18n';
import { PhotoSlot } from '@/ui/PhotoSlot';
import { Card, Loading, Row, Screen, T, Tag } from '@/ui/kit';
import { TOUCH, radius, space, useColors } from '@/ui/theme';

type Filter = MealType | 'vegetarian' | 'high-protein';
const FILTERS: Filter[] = [...MEAL_TYPES, 'vegetarian', 'high-protein'];

export default function Recipes() {
  const t = useT();
  const c = useColors();
  const recipes = useRecipes();
  const { limits } = useEntitlements();
  const [active, setActive] = useState<Filter[]>([]);

  if (recipes.isLoading) return <Loading />;
  const toggle = (f: Filter) =>
    setActive((list) => (list.includes(f) ? list.filter((x) => x !== f) : [...list, f]));
  const mealFilters = active.filter((f): f is MealType =>
    (MEAL_TYPES as readonly string[]).includes(f),
  );
  const shown = (recipes.data ?? []).filter(
    (r) =>
      (mealFilters.length === 0 || mealFilters.includes(r.mealType)) &&
      (!active.includes('vegetarian') || r.tags.includes('vegetarian')) &&
      (!active.includes('high-protein') || r.tags.includes('high-protein')),
  );

  return (
    <Screen>
      <T v="title">{t('recipes.title')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {FILTERS.map((f) => {
          const on = active.includes(f);
          return (
            <Pressable
              key={f}
              testID={`filter-${f}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => toggle(f)}
              style={{
                minHeight: TOUCH,
                paddingHorizontal: space.md,
                justifyContent: 'center',
                borderRadius: radius.pill,
                backgroundColor: on ? c.accent : c.sunken,
              }}
            >
              <T v="label" color={on ? c.onAccent : c.muted}>
                {t(`recipes.filter.${f}`)}
              </T>
            </Pressable>
          );
        })}
      </View>
      {shown.length === 0 ? <T muted>{t('recipes.none')}</T> : null}
      {shown.map((r) => {
        // The first N recipes in the fixed order are open on the free tier.
        const open = !limits || recipeUnlocked(limits, r.sortOrder);
        return (
          <Pressable
            key={r.slug}
            testID={`recipe-${r.slug}`}
            accessibilityRole="link"
            accessibilityLabel={open ? r.title : t('recipes.lockedLabel', { title: r.title })}
            onPress={() => router.push(open ? `/recipe/${r.slug}` : '/paywall?from=recipes')}
          >
            <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
              <PhotoSlot uri={r.imageUrl} label={r.title} height={150} />
              <View style={{ padding: space.md, gap: space.xs }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T v="heading" style={{ flex: 1 }}>
                    {r.title}
                  </T>
                  {open ? null : <Ionicons name="lock-closed" size={18} color={c.muted} />}
                </Row>
                <T v="caption" muted>
                  {t('recipes.line', {
                    meal: t(`meal.${r.mealType}`),
                    kcal: formatNumber(r.nutrition.kcal),
                    protein: r.nutrition.protein_g,
                    minutes: r.prepMinutes,
                  })}
                </T>
                <Row style={{ flexWrap: 'wrap' }}>
                  {r.reviewed ? <Tag label={t('recipes.reviewed')} /> : null}
                  {r.tags.includes('vegetarian') ? (
                    <Tag tone="neutral" label={t('recipes.filter.vegetarian')} />
                  ) : null}
                  {open ? null : <Tag tone="warn" label={t('recipes.pro')} />}
                </Row>
              </View>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}
