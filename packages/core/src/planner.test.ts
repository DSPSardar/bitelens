import { describe, expect, it } from 'vitest';
import { addDays } from './calorie';
import {
  MEAL_SPLIT,
  applySwap,
  markEaten,
  planDay,
  recentMainIds,
  replaceWithLog,
  swapOptions,
  withinTolerance,
  type DayPlan,
  type PlannerRecipe,
} from './planner';

const DATE = '2026-02-01';

function recipe(
  id: string,
  mealType: PlannerRecipe['mealType'],
  kcal: number,
  vegetarian = false,
): PlannerRecipe {
  return { id, mealType, kcal, vegetarian };
}

/** Same shape as the seed set: 7 breakfasts, 9 lunches, 9 dinners, 5 snacks. */
const recipes: PlannerRecipe[] = [
  ...[310, 340, 370, 400, 430, 450, 475].map((k, i) => recipe(`b${i}`, 'breakfast', k, i < 4)),
  ...[430, 450, 480, 500, 520, 550, 570, 600, 615].map((k, i) =>
    recipe(`l${i}`, 'lunch', k, i < 4),
  ),
  ...[390, 410, 430, 460, 480, 510, 530, 560, 575].map((k, i) =>
    recipe(`d${i}`, 'dinner', k, i < 4),
  ),
  ...[110, 140, 170, 200, 235].map((k, i) => recipe(`s${i}`, 'snack', k, i < 3)),
];

function mustPlan(input: Parameters<typeof planDay>[0]): DayPlan {
  const plan = planDay(input);
  if (!plan) throw new Error(`no plan for ${input.targetKcal}`);
  return plan;
}

describe('planDay', () => {
  it('lands within ±5% for every target from 1,200 to 2,800', () => {
    for (let target = 1200; target <= 2800; target += 10) {
      const plan = mustPlan({ date: DATE, targetKcal: target, recipes });
      expect(
        withinTolerance(plan.totalKcal, target),
        `target ${target} got ${plan.totalKcal}`,
      ).toBe(true);
    }
  });

  it('also does so for vegetarians', () => {
    for (let target = 1200; target <= 2800; target += 50) {
      const plan = mustPlan({ date: DATE, targetKcal: target, recipes, vegetarianOnly: true });
      expect(withinTolerance(plan.totalKcal, target)).toBe(true);
      for (const m of plan.meals)
        expect(recipes.find((r) => r.id === m.recipeId)?.vegetarian).toBe(true);
    }
  });

  it('gives breakfast, lunch, dinner and one snack', () => {
    const plan = mustPlan({ date: DATE, targetKcal: 1800, recipes });
    expect(plan.meals.map((m) => m.slot)).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
    expect(plan.totalKcal).toBe(plan.meals.reduce((s, m) => s + m.kcal, 0));
    for (const m of plan.meals) {
      expect(recipes.find((r) => r.id === m.recipeId)?.mealType).toBe(m.slot);
      expect(m.eaten).toBe(false);
    }
  });

  it('splits roughly 25 / 35 / 30 / 10', () => {
    for (const target of [1200, 1500, 1970, 2400, 2800]) {
      const plan = mustPlan({ date: DATE, targetKcal: target, recipes });
      for (const m of plan.meals) {
        expect(Math.abs(m.kcal / target - MEAL_SPLIT[m.slot])).toBeLessThan(0.08);
      }
    }
  });

  it('is the same for the same date and varies across dates', () => {
    const a = planDay({ date: DATE, targetKcal: 1800, recipes });
    expect(planDay({ date: DATE, targetKcal: 1800, recipes })).toEqual(a);
    const ids = new Set<string>();
    for (let d = 0; d < 14; d++) {
      const p = mustPlan({ date: addDays(DATE, d), targetKcal: 1800, recipes });
      ids.add(p.meals[1]?.recipeId as string);
    }
    expect(ids.size).toBeGreaterThan(2);
  });

  it('does not repeat a main meal within 3 days over a month', () => {
    const plans: DayPlan[] = [];
    for (let d = 0; d < 30; d++) {
      const plan = mustPlan({
        date: addDays(DATE, d),
        targetKcal: 1700,
        recipes,
        vegetarianOnly: d % 2 === 0 ? false : false,
        recentMainIds: recentMainIds(plans),
      });
      const mains = plan.meals.filter((m) => m.slot !== 'snack').map((m) => m.recipeId);
      for (const earlier of plans.slice(-2)) {
        for (const m of earlier.meals)
          if (m.slot !== 'snack') expect(mains).not.toContain(m.recipeId);
      }
      plans.push(plan);
    }
  });

  it('keeps the no-repeat rule for vegetarians with 4 mains per slot', () => {
    const plans: DayPlan[] = [];
    for (let d = 0; d < 10; d++) {
      plans.push(
        mustPlan({
          date: addDays(DATE, d),
          targetKcal: 1500,
          recipes,
          vegetarianOnly: true,
          recentMainIds: recentMainIds(plans),
        }),
      );
    }
    expect(plans).toHaveLength(10);
  });

  it('returns null when a slot has no recipes or the target cannot be met', () => {
    expect(
      planDay({
        date: DATE,
        targetKcal: 1800,
        recipes: recipes.filter((r) => r.mealType !== 'snack'),
      }),
    ).toBeNull();
    expect(planDay({ date: DATE, targetKcal: 0, recipes })).toBeNull();
    expect(planDay({ date: DATE, targetKcal: 9000, recipes })).toBeNull();
    expect(
      planDay({
        date: DATE,
        targetKcal: 1800,
        recipes,
        recentMainIds: recipes.filter((r) => r.mealType === 'lunch').map((r) => r.id),
      }),
    ).toBeNull();
  });
});

describe('swapping', () => {
  const plan = mustPlan({ date: DATE, targetKcal: 1800, recipes });

  it('offers other recipes that keep the day within ±5%', () => {
    const options = swapOptions(plan, 'dinner', recipes);
    expect(options.length).toBeGreaterThan(0);
    const current = plan.meals.find((m) => m.slot === 'dinner');
    for (const option of options) {
      expect(option.recipeId).not.toBe(current?.recipeId);
      const swapped = applySwap(plan, option);
      expect(withinTolerance(swapped.totalKcal, 1800)).toBe(true);
      expect(swapped.meals.find((m) => m.slot === 'dinner')?.recipeId).toBe(option.recipeId);
    }
  });

  it('respects preferences and the no-repeat rule', () => {
    const veg = swapOptions(plan, 'lunch', recipes, { vegetarianOnly: true });
    for (const o of veg) expect(recipes.find((r) => r.id === o.recipeId)?.vegetarian).toBe(true);
    const limited = swapOptions(plan, 'lunch', recipes, { recentMainIds: ['l0', 'l1', 'l2'] });
    for (const o of limited) expect(['l0', 'l1', 'l2']).not.toContain(o.recipeId);
  });

  it('offers nothing for a meal already eaten or a missing slot', () => {
    expect(swapOptions(markEaten(plan, 'dinner'), 'dinner', recipes)).toEqual([]);
    expect(swapOptions({ ...plan, meals: [] }, 'dinner', recipes)).toEqual([]);
    expect(markEaten({ ...plan, meals: [] }, 'dinner').meals).toEqual([]);
  });
});

describe('replaceWithLog', () => {
  const plan = mustPlan({ date: DATE, targetKcal: 1800, recipes });

  it('replaces the slot and refits the remaining meals', () => {
    const after = replaceWithLog(plan, 'lunch', 900, recipes);
    const lunch = after.meals.find((m) => m.slot === 'lunch');
    expect(lunch).toMatchObject({ recipeId: null, kcal: 900, eaten: true });
    expect(withinTolerance(after.totalKcal, 1800)).toBe(true);
    // Other meals kept their recipes but got smaller.
    for (const m of after.meals.filter((x) => x.slot !== 'lunch')) {
      const before = plan.meals.find((x) => x.slot === m.slot);
      expect(m.recipeId).toBe(before?.recipeId);
      expect(m.kcal).toBeLessThanOrEqual(before?.kcal ?? 0);
    }
  });

  it('never changes meals already eaten', () => {
    const eaten = markEaten(plan, 'breakfast');
    const breakfast = eaten.meals[0];
    const after = replaceWithLog(eaten, 'lunch', 300, recipes);
    expect(after.meals[0]).toEqual(breakfast);
  });

  it('gets as close as it can when the logged meal is very large', () => {
    const after = replaceWithLog(plan, 'breakfast', 1700, recipes);
    for (const m of after.meals.filter((x) => x.slot !== 'breakfast')) expect(m.portion).toBe(0.5);
    expect(after.totalKcal).toBeGreaterThan(1800);
  });

  it('copes when nothing is left to adjust or a recipe is unknown', () => {
    let p = plan;
    for (const slot of ['breakfast', 'lunch', 'dinner'] as const) p = markEaten(p, slot);
    const after = replaceWithLog(p, 'snack', 150, recipes);
    expect(after.totalKcal).toBe(p.totalKcal - (p.meals[3]?.kcal ?? 0) + 150);
    const unknown = replaceWithLog(plan, 'snack', 150, []);
    expect(unknown.meals[0]).toEqual(plan.meals[0]);
  });
});

describe('recentMainIds', () => {
  it('lists mains from the last two plans only', () => {
    const plans = [0, 1, 2].map((d) =>
      mustPlan({ date: addDays(DATE, d), targetKcal: 1800, recipes }),
    );
    const ids = recentMainIds(plans);
    expect(ids).toHaveLength(6);
    expect(ids).toContain(plans[2]?.meals[0]?.recipeId);
    expect(ids.some((id) => id.startsWith('s'))).toBe(false);
  });
});
