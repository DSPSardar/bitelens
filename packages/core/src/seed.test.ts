import { describe, expect, it } from 'vitest';
import ingredientsJson from '../../../supabase/seed/ingredients.json';
import recipesJson from '../../../supabase/seed/recipes.json';
import { addDays } from './calorie';
import { checkRecipe, recipeNutrition, type Ingredient, type RecipeDef } from './nutrition';
import {
  planDay,
  recentMainIds,
  withinTolerance,
  type DayPlan,
  type PlannerRecipe,
} from './planner';

/** Checks the real seed data against the spec (section 7) with the real engine. */
const ingredients = ingredientsJson as Ingredient[];
const recipes = recipesJson as RecipeDef[];
const bySlug = new Map(ingredients.map((i) => [i.slug, i]));
const nutrition = new Map(recipes.map((r) => [r.slug, recipeNutrition(r, bySlug)]));
const plannerRecipes: PlannerRecipe[] = recipes.map((r) => ({
  id: r.slug,
  mealType: r.meal_type,
  kcal: nutrition.get(r.slug)?.kcal ?? 0,
  vegetarian: r.tags.includes('vegetarian'),
}));

describe('seed ingredients', () => {
  it('has about 150 ingredients, each with a USDA source ID and sane values', () => {
    expect(ingredients.length).toBeGreaterThanOrEqual(130);
    expect(new Set(ingredients.map((i) => i.slug)).size).toBe(ingredients.length);
    for (const i of ingredients) {
      expect(Number.isInteger(i.source_id) && i.source_id > 0, i.slug).toBe(true);
      for (const v of [i.kcal, i.protein_g, i.carbs_g, i.fat_g, i.fibre_g]) {
        expect(Number.isFinite(v) && v >= 0, i.slug).toBe(true);
      }
      expect(i.kcal, i.slug).toBeLessThanOrEqual(902);
      expect(i.protein_g + i.carbs_g + i.fat_g, i.slug).toBeLessThanOrEqual(101);
      // Calories should roughly agree with the macros (4/4/9). Fibre counts for less, so the
      // low end is worked out without it.
      const high = 4 * i.protein_g + 4 * i.carbs_g + 9 * i.fat_g;
      const low = high - 4 * i.fibre_g;
      expect(i.kcal, i.slug).toBeGreaterThanOrEqual(low * 0.75 - 40);
      expect(i.kcal, i.slug).toBeLessThanOrEqual(high * 1.25 + 40);
    }
  });
});

describe('seed recipes', () => {
  it('has 36 recipes: 7 breakfasts, 11 lunches, 12 dinners, 6 snacks', () => {
    expect(recipes).toHaveLength(36);
    const count = (t: string) => recipes.filter((r) => r.meal_type === t).length;
    expect([count('breakfast'), count('lunch'), count('dinner'), count('snack')]).toEqual([
      7, 11, 12, 6,
    ]);
    expect(new Set(recipes.map((r) => r.slug)).size).toBe(36);
  });

  it('every recipe is halal, unreviewed, has steps, and passes the recipe rules', () => {
    for (const r of recipes) {
      expect(r.tags, r.slug).toContain('halal');
      expect(r.reviewed, r.slug).toBe(false);
      expect(r.steps.length, r.slug).toBeGreaterThanOrEqual(3);
      expect(r.ingredients.length, r.slug).toBeGreaterThanOrEqual(3);
      const n = nutrition.get(r.slug);
      if (!n) throw new Error(r.slug);
      expect(checkRecipe(r, n), r.slug).toEqual([]);
      expect(r.tags.includes('high-protein'), r.slug).toBe(n.protein_g >= 25);
    }
  });

  it('vegetarian recipes contain no meat or fish, and there are enough for variety', () => {
    const meat = /chicken|beef|lamb|mutton|goat|fish|tilapia|salmon|shrimp|tuna|turkey/;
    for (const r of recipes) {
      const hasMeat = r.ingredients.some((l) => meat.test(l.ingredient));
      expect(r.tags.includes('vegetarian'), r.slug).toBe(!hasMeat);
    }
    for (const type of ['breakfast', 'lunch', 'dinner'] as const) {
      const n = recipes.filter((r) => r.meal_type === type && r.tags.includes('vegetarian')).length;
      expect(n, type).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('planner with the real recipes', () => {
  it('lands within ±5% for every target from 1,200 to 2,800 kcal', () => {
    for (let target = 1200; target <= 2800; target += 10) {
      const plan = planDay({ date: '2026-03-01', targetKcal: target, recipes: plannerRecipes });
      expect(plan, `no plan for ${target}`).not.toBeNull();
      expect(withinTolerance(plan?.totalKcal ?? 0, target), `target ${target}`).toBe(true);
    }
  });

  it('does so for vegetarians too', () => {
    for (let target = 1200; target <= 2800; target += 10) {
      const plan = planDay({
        date: '2026-03-01',
        targetKcal: target,
        recipes: plannerRecipes,
        vegetarianOnly: true,
      });
      expect(withinTolerance(plan?.totalKcal ?? 0, target), `target ${target}`).toBe(true);
    }
  });

  it('plans 60 days in a row without repeating a main within 3 days', () => {
    for (const vegetarianOnly of [false, true]) {
      for (const target of [1200, 1970, 2800]) {
        const plans: DayPlan[] = [];
        for (let d = 0; d < 60; d++) {
          const recent = recentMainIds(plans);
          const plan = planDay({
            date: addDays('2026-03-01', d),
            targetKcal: target,
            recipes: plannerRecipes,
            vegetarianOnly,
            recentMainIds: recent,
          });
          if (!plan) throw new Error(`no plan: day ${d}, target ${target}, veg ${vegetarianOnly}`);
          expect(withinTolerance(plan.totalKcal, target)).toBe(true);
          for (const m of plan.meals)
            if (m.slot !== 'snack') expect(recent).not.toContain(m.recipeId);
          plans.push(plan);
        }
      }
    }
  });
});
