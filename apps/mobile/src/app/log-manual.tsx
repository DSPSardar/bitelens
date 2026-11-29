import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { MealType } from '@bitelens/core';
import {
  useDayPlan,
  useEntitlements,
  useFoods,
  useLogMeal,
  usePlanState,
  useRecipes,
} from '@/data/hooks';
import type { LogItem } from '@/data/types';
import { formatNumber, useT } from '@/i18n';
import { todayIso } from '@/lib/dates';
import { SlotPicker, slotForNow } from '@/ui/SlotPicker';
import { Button, Card, Choice, Field, Row, Screen, T } from '@/ui/kit';
import { space } from '@/ui/theme';

/** What the search can return: a recipe (per serving) or an ingredient (per 100 g). */
interface Hit {
  key: string;
  name: string;
  kind: 'recipe' | 'food';
  /** Calories for one serving (recipe) or 100 g (food). */
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Manual entry: search recipes and ingredients, for when the camera is not wanted. */
export default function LogManual() {
  const t = useT();
  const today = todayIso();
  const recipes = useRecipes().data;
  const foods = useFoods().data;
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Hit | null>(null);
  const [amount, setAmount] = useState('');
  const [slot, setSlot] = useState<MealType>(slotForNow());
  const { profile, goal } = usePlanState(today);
  const { limits } = useEntitlements();
  const plan =
    useDayPlan(
      today,
      goal?.dailyTargetKcal ?? null,
      profile?.vegetarian ?? false,
      limits?.planner ?? false,
    ).data ?? null;
  const logMeal = useLogMeal();

  const hits = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const all: Hit[] = [
      ...(recipes ?? []).map((r) => ({
        key: `r:${r.slug}`,
        name: r.title,
        kind: 'recipe' as const,
        kcal: r.nutrition.kcal,
        protein: r.nutrition.protein_g,
        carbs: r.nutrition.carbs_g,
        fat: r.nutrition.fat_g,
      })),
      ...(foods ?? []).map((f) => ({
        key: `f:${f.slug}`,
        name: f.name,
        kind: 'food' as const,
        kcal: f.nutrition.kcal,
        protein: f.nutrition.protein_g,
        carbs: f.nutrition.carbs_g,
        fat: f.nutrition.fat_g,
      })),
    ];
    return all.filter((h) => words.every((w) => h.name.toLowerCase().includes(w))).slice(0, 12);
  }, [query, recipes, foods]);

  // Recipes are entered in servings, ingredients in grams.
  const quantity = Number(amount.replace(',', '.'));
  const factor = picked ? (picked.kind === 'recipe' ? quantity : quantity / 100) : 0;
  const valid =
    picked !== null && quantity > 0 && quantity <= (picked.kind === 'recipe' ? 10 : 2000);
  const kcal = valid && picked ? Math.round(picked.kcal * factor) : 0;

  const save = () => {
    if (!picked || !valid) return;
    const item: LogItem = {
      name: picked.name,
      calories: kcal,
      protein_g: Math.round(picked.protein * factor * 10) / 10,
      carbs_g: Math.round(picked.carbs * factor * 10) / 10,
      fat_g: Math.round(picked.fat * factor * 10) / 10,
      ...(picked.kind === 'food' ? { portion_grams: quantity } : {}),
    };
    logMeal.mutate(
      {
        plan,
        recipes: recipes ?? [],
        log: {
          date: today,
          source: 'manual',
          slot,
          items: [item],
          totalKcal: kcal,
          photoPath: null,
        },
      },
      { onSuccess: () => router.back() },
    );
  };

  return (
    <Screen
      footer={
        <>
          {picked ? (
            <Button
              testID="manual-save"
              label={t('manual.save')}
              disabled={!valid}
              loading={logMeal.isPending}
              onPress={save}
            />
          ) : null}
          <Button kind="ghost" label={t('common.cancel')} onPress={() => router.back()} />
        </>
      }
    >
      <T v="title">{t('manual.title')}</T>
      {picked ? (
        <>
          <Card>
            <T v="heading">{picked.name}</T>
            <T v="caption" muted>
              {t(picked.kind === 'recipe' ? 'manual.perServing' : 'manual.per100g', {
                kcal: formatNumber(picked.kcal),
              })}
            </T>
            <Button kind="ghost" label={t('manual.change')} onPress={() => setPicked(null)} />
          </Card>
          <Row>
            <Field
              testID="manual-amount"
              label={t(picked.kind === 'recipe' ? 'manual.servings' : 'manual.grams')}
              suffix={picked.kind === 'recipe' ? undefined : 'g'}
              keyboardType="decimal-pad"
              maxLength={5}
              value={amount}
              onChangeText={setAmount}
            />
          </Row>
          <View style={{ gap: space.xs }}>
            <T v="display" testID="manual-kcal">
              {formatNumber(kcal)}
            </T>
            <T muted>{t('common.kcal')}</T>
          </View>
          <T v="label" muted>
            {t('scan.whichMeal')}
          </T>
          <SlotPicker value={slot} onChange={setSlot} />
        </>
      ) : (
        <>
          <Field
            testID="manual-search"
            label={t('manual.search')}
            placeholder={t('manual.searchHint')}
            value={query}
            onChangeText={setQuery}
            autoFocus
          />
          {query.trim() && hits.length === 0 ? <T muted>{t('manual.noResults')}</T> : null}
          {hits.map((hit) => (
            <Choice
              key={hit.key}
              testID={`hit-${hit.key}`}
              label={hit.name}
              hint={t(hit.kind === 'recipe' ? 'manual.perServing' : 'manual.per100g', {
                kcal: formatNumber(hit.kcal),
              })}
              selected={false}
              onPress={() => {
                setPicked(hit);
                setAmount(hit.kind === 'recipe' ? '1' : '100');
              }}
            />
          ))}
        </>
      )}
    </Screen>
  );
}
