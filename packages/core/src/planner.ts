import type { IsoDate } from './calorie';
import { MEAL_TYPES, type MealType } from './nutrition';

/**
 * Daily meal planner (spec section 7). Pure functions.
 *
 * A day is breakfast, lunch, dinner and one snack, split roughly 25 / 35 / 30 / 10, with a
 * total within ±5% of the calorie target. Recipes have fixed calories per serving, so the
 * planner reaches the target by choosing a portion for each meal (0.5× to 2× in quarter steps).
 */
export const MEAL_SPLIT: Readonly<Record<MealType, number>> = {
  breakfast: 0.25,
  lunch: 0.35,
  dinner: 0.3,
  snack: 0.1,
};
export const PORTIONS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
export const PLAN_TOLERANCE = 0.05;
/** A main meal is not repeated within this many days. */
export const NO_REPEAT_DAYS = 3;
/** How many recipes per slot the planner will try before giving up. */
const CANDIDATES_PER_SLOT = 4;

export interface PlannerRecipe {
  id: string;
  mealType: MealType;
  /** Calories for one serving. */
  kcal: number;
  vegetarian: boolean;
}

export interface PlannedMeal {
  slot: MealType;
  /** Null when the slot was replaced by a logged meal (a scan or manual entry). */
  recipeId: string | null;
  portion: number;
  kcal: number;
  eaten: boolean;
}

export interface DayPlan {
  date: IsoDate;
  targetKcal: number;
  meals: PlannedMeal[];
  totalKcal: number;
}

export interface PlannerOptions {
  vegetarianOnly?: boolean;
  /** Main-meal recipe ids used on the previous two days. */
  recentMainIds?: readonly string[];
}

export interface PlanDayInput extends PlannerOptions {
  date: IsoDate;
  targetKcal: number;
  recipes: readonly PlannerRecipe[];
}

const isMain = (slot: MealType): boolean => slot !== 'snack';
const total = (meals: readonly PlannedMeal[]): number => meals.reduce((s, m) => s + m.kcal, 0);
const mealKcal = (recipe: PlannerRecipe, portion: number): number =>
  Math.round(recipe.kcal * portion);

export function withinTolerance(totalKcal: number, targetKcal: number): boolean {
  return Math.abs(totalKcal - targetKcal) <= targetKcal * PLAN_TOLERANCE;
}

/** Stable string hash (FNV-1a) so the same date always gives the same plan. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function pool(
  slot: MealType,
  recipes: readonly PlannerRecipe[],
  opts: PlannerOptions,
): PlannerRecipe[] {
  const recent = new Set(opts.recentMainIds ?? []);
  return recipes.filter(
    (r) =>
      r.mealType === slot &&
      r.kcal > 0 &&
      (!opts.vegetarianOnly || r.vegetarian) &&
      !(isMain(slot) && recent.has(r.id)),
  );
}

interface Fit {
  portions: number[];
  totalKcal: number;
  /** How far the meals are from the 25/35/30/10 split, in kcal. */
  splitError: number;
}

/**
 * Best portions for a fixed set of recipes: among combinations within ±5% of the target,
 * the one closest to the split; if none is within tolerance, the one closest to the target.
 */
function fitPortions(
  recipes: readonly PlannerRecipe[],
  slotTargets: readonly number[],
  fixedKcal: number,
  targetKcal: number,
): Fit & { ok: boolean } {
  let best: Fit & { ok: boolean } = {
    ok: false,
    portions: [],
    totalKcal: Infinity,
    splitError: Infinity,
  };
  const portions: number[] = new Array<number>(recipes.length).fill(1);

  const visit = (i: number, sum: number, splitError: number): void => {
    if (i === recipes.length) {
      const ok = withinTolerance(sum, targetKcal);
      const better =
        (ok && !best.ok) ||
        (ok === best.ok &&
          (ok
            ? splitError < best.splitError
            : Math.abs(sum - targetKcal) < Math.abs(best.totalKcal - targetKcal)));
      if (better) best = { ok, portions: [...portions], totalKcal: sum, splitError };
      return;
    }
    const recipe = recipes[i] as PlannerRecipe;
    for (const p of PORTIONS) {
      portions[i] = p;
      const kcal = mealKcal(recipe, p);
      visit(i + 1, sum + kcal, splitError + Math.abs(kcal - (slotTargets[i] as number)));
    }
  };
  visit(0, fixedKcal, 0);
  return best;
}

/**
 * Plans one day. Returns null when no combination of the available recipes lands within
 * ±5% of the target (for example, too few recipes left after the no-repeat rule).
 */
export function planDay(input: PlanDayInput): DayPlan | null {
  const { date, targetKcal, recipes } = input;
  if (!(targetKcal > 0)) return null;

  const slotTargets = MEAL_TYPES.map((slot) => targetKcal * MEAL_SPLIT[slot]);
  const candidates = MEAL_TYPES.map((slot, i) =>
    pool(slot, recipes, input)
      // Vary by date, but prefer recipes that can get near this slot's share at all.
      .map((r) => ({
        r,
        reach: Math.min(
          ...PORTIONS.map((p) => Math.abs(mealKcal(r, p) - (slotTargets[i] as number))),
        ),
        order: hash(`${date}:${r.id}`),
      }))
      .sort((a, b) => {
        const aNear = a.reach <= (slotTargets[i] as number) * 0.15 ? 0 : 1;
        const bNear = b.reach <= (slotTargets[i] as number) * 0.15 ? 0 : 1;
        return aNear - bNear || a.order - b.order;
      })
      .slice(0, CANDIDATES_PER_SLOT)
      .map((c) => c.r),
  );
  if (candidates.some((c) => c.length === 0)) return null;

  // Try recipe combinations in preference order; the first that fits wins.
  const pick = [0, 0, 0, 0];
  const sizes = candidates.map((c) => c.length);
  for (;;) {
    const chosen = candidates.map((c, i) => c[pick[i] as number] as PlannerRecipe);
    const fit = fitPortions(chosen, slotTargets, 0, targetKcal);
    if (fit.ok) {
      const meals = chosen.map((r, i) => ({
        slot: MEAL_TYPES[i] as MealType,
        recipeId: r.id,
        portion: fit.portions[i] as number,
        kcal: mealKcal(r, fit.portions[i] as number),
        eaten: false,
      }));
      return { date, targetKcal, meals, totalKcal: total(meals) };
    }
    let i = pick.length - 1;
    while (i >= 0 && (pick[i] as number) + 1 >= (sizes[i] as number)) pick[i--] = 0;
    if (i < 0) return null;
    pick[i] = (pick[i] as number) + 1;
  }
}

/**
 * Other recipes that could take this slot while keeping the day within ±5%.
 * Each option already has its portion chosen.
 */
export function swapOptions(
  plan: DayPlan,
  slot: MealType,
  recipes: readonly PlannerRecipe[],
  opts: PlannerOptions = {},
): PlannedMeal[] {
  const current = plan.meals.find((m) => m.slot === slot);
  if (!current || current.eaten) return [];
  const others = plan.totalKcal - current.kcal;
  const out: PlannedMeal[] = [];
  for (const r of pool(slot, recipes, opts)) {
    if (r.id === current.recipeId) continue;
    let best: PlannedMeal | null = null;
    for (const p of PORTIONS) {
      const kcal = mealKcal(r, p);
      if (!withinTolerance(others + kcal, plan.targetKcal)) continue;
      if (
        !best ||
        Math.abs(others + kcal - plan.targetKcal) < Math.abs(others + best.kcal - plan.targetKcal)
      ) {
        best = { slot, recipeId: r.id, portion: p, kcal, eaten: false };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => (a.recipeId as string).localeCompare(b.recipeId as string));
}

function withMeal(plan: DayPlan, meal: PlannedMeal): DayPlan {
  const meals = plan.meals.map((m) => (m.slot === meal.slot ? meal : m));
  return { ...plan, meals, totalKcal: total(meals) };
}

/** Puts a meal from `swapOptions` into the plan. */
export const applySwap = (plan: DayPlan, meal: PlannedMeal): DayPlan => withMeal(plan, meal);

/** Marks a planned meal as eaten, so later changes leave it alone. */
export function markEaten(plan: DayPlan, slot: MealType): DayPlan {
  const meal = plan.meals.find((m) => m.slot === slot);
  return meal ? withMeal(plan, { ...meal, eaten: true }) : plan;
}

/**
 * A logged meal (scan or manual entry) replaces a planned one. Meals not yet eaten keep
 * their recipes, and their portions are refitted so the day ends as close to the target
 * as it can. Meals already eaten are never changed.
 */
export function replaceWithLog(
  plan: DayPlan,
  slot: MealType,
  loggedKcal: number,
  recipes: readonly PlannerRecipe[],
): DayPlan {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const logged: PlannedMeal = {
    slot,
    recipeId: null,
    portion: 1,
    kcal: Math.round(loggedKcal),
    eaten: true,
  };
  const meals = plan.meals.map((m) => (m.slot === slot ? logged : m));

  const open = meals
    .map((m, index) => ({ m, index, recipe: m.recipeId ? byId.get(m.recipeId) : undefined }))
    .filter(
      (x): x is { m: PlannedMeal; index: number; recipe: PlannerRecipe } =>
        !x.m.eaten && !!x.recipe,
    );
  const fixedKcal = total(meals) - open.reduce((s, x) => s + x.m.kcal, 0);
  const slotTargets = open.map((x) => plan.targetKcal * MEAL_SPLIT[x.m.slot]);
  const fit = fitPortions(
    open.map((x) => x.recipe),
    slotTargets,
    fixedKcal,
    plan.targetKcal,
  );

  open.forEach((x, i) => {
    const portion = fit.portions[i] as number;
    meals[x.index] = { ...x.m, portion, kcal: mealKcal(x.recipe, portion) };
  });
  return { ...plan, meals, totalKcal: total(meals) };
}

/** Main-meal recipe ids from earlier plans, for the no-repeat rule. */
export function recentMainIds(previousPlans: readonly DayPlan[]): string[] {
  return previousPlans
    .slice(-(NO_REPEAT_DAYS - 1))
    .flatMap((p) =>
      p.meals.filter((m) => isMain(m.slot) && m.recipeId).map((m) => m.recipeId as string),
    );
}
