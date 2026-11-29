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

/**
 * What the search can return: a recipe, counted in servings, or an ingredient, counted in its
 * kitchen measure (cups, spoons, pieces). Amounts are never entered in grams.
 */
interface Hit {
  key: string;
  name: string;
  kind: 'recipe' | 'food';
  /** Unit words for one and for many, e.g. "cup" / "cups". Empty for recipes. */
  unitOne: string;
  unitMany: string;
  /** Grams in one unit (ingredients only), kept for the log. */
  unitGrams: number;
  /** Calories and macros for one serving (recipe) or one unit (food). */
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
        unitOne: '',
        unitMany: '',
        unitGrams: 0,
        kcal: r.nutrition.kcal,
        protein: r.nutrition.protein_g,
        carbs: r.nutrition.carbs_g,
        fat: r.nutrition.fat_g,
      })),
      ...(foods ?? []).map((f) => ({
        key: `f:${f.slug}`,
        name: f.name,
        kind: 'food' as const,
        unitOne: f.measure.one,
        unitMany: f.measure.many,
        unitGrams: f.measure.grams,
        kcal: (f.nutrition.kcal * f.measure.grams) / 100,
        protein: (f.nutrition.protein_g * f.measure.grams) / 100,
        carbs: (f.nutrition.carbs_g * f.measure.grams) / 100,
        fat: (f.nutrition.fat_g * f.measure.grams) / 100,
      })),
    ];
    return all.filter((h) => words.every((w) => h.name.toLowerCase().includes(w))).slice(0, 12);
  }, [query, recipes, foods]);

  // Recipes are entered in servings, ingredients in cups, spoons or pieces.
  const quantity = Number(amount.replace(',', '.'));
  const factor = picked ? quantity : 0;
  const valid = picked !== null && quantity >= 0.25 && quantity <= 20;
  const kcal = valid && picked ? Math.round(picked.kcal * factor) : 0;

  const save = () => {
    if (!picked || !valid) return;
    const item: LogItem = {
      name: picked.name,
      calories: kcal,
      protein_g: Math.round(picked.protein * factor * 10) / 10,
      carbs_g: Math.round(picked.carbs * factor * 10) / 10,
      fat_g: Math.round(picked.fat * factor * 10) / 10,
      ...(picked.kind === 'food' ? { portion_grams: Math.round(quantity * picked.unitGrams) } : {}),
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
              {t(picked.kind === 'recipe' ? 'manual.perServing' : 'manual.perUnit', {
                kcal: formatNumber(Math.round(picked.kcal)),
                unit: picked.unitOne,
              })}
            </T>
            <Button kind="ghost" label={t('manual.change')} onPress={() => setPicked(null)} />
          </Card>
          <Row>
            <Field
              testID="manual-amount"
              label={t(picked.kind === 'recipe' ? 'manual.servings' : 'manual.howMany')}
              suffix={
                picked.kind === 'recipe'
                  ? undefined
                  : quantity > 1
                    ? picked.unitMany
                    : picked.unitOne
              }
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
              hint={t(hit.kind === 'recipe' ? 'manual.perServing' : 'manual.perUnit', {
                kcal: formatNumber(Math.round(hit.kcal)),
                unit: hit.unitOne,
              })}
              selected={false}
              onPress={() => {
                setPicked(hit);
                setAmount('1');
              }}
            />
          ))}
        </>
      )}
    </Screen>
  );
}
