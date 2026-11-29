/**
 * Recipe nutrition is always computed from ingredient quantities, never typed in
 * (spec section 7). Field names mirror the database rows and seed files.
 */
import type { KitchenMeasure } from './measure';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_TYPES: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export type RecipeTag = 'halal' | 'vegetarian' | 'high-protein';

/** Values per 100 g. */
export interface Ingredient {
  slug: string;
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
  /** USDA FoodData Central ID. */
  source_id: number;
  /** How to measure this at home without a scale. */
  measure: KitchenMeasure & { source: 'usda' | 'kitchen' };
}

export interface RecipeDef {
  slug: string;
  title: string;
  meal_type: MealType;
  servings: number;
  prep_minutes: number;
  tags: readonly string[];
  ingredients: readonly { ingredient: string; grams: number }[];
  steps: readonly string[];
  /** Stays false until a registered dietitian signs off. */
  reviewed: boolean;
  /** Optional food photo. See docs/PHOTO_CREDITS.md. */
  image_url?: string;
}

export interface Nutrition {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fibre_g: number;
}

export const RECIPE_RULES = {
  maxPrepMinutes: 30,
  mainProteinMinG: 25,
  mainProteinMaxG: 35,
  mainFibreMinG: 6,
} as const;

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Nutrition for one serving. Throws if an ingredient is unknown, so bad seed data fails loudly. */
export function recipeNutrition(
  recipe: Pick<RecipeDef, 'slug' | 'servings' | 'ingredients'>,
  ingredients: ReadonlyMap<string, Pick<Ingredient, keyof Nutrition>>,
): Nutrition {
  if (!(recipe.servings > 0)) throw new Error(`Recipe ${recipe.slug} has no servings`);
  const total: Nutrition = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fibre_g: 0 };
  for (const line of recipe.ingredients) {
    const ing = ingredients.get(line.ingredient);
    if (!ing) throw new Error(`Recipe ${recipe.slug} uses unknown ingredient ${line.ingredient}`);
    const f = line.grams / 100;
    total.kcal += ing.kcal * f;
    total.protein_g += ing.protein_g * f;
    total.carbs_g += ing.carbs_g * f;
    total.fat_g += ing.fat_g * f;
    total.fibre_g += ing.fibre_g * f;
  }
  return {
    kcal: Math.round(total.kcal / recipe.servings),
    protein_g: round1(total.protein_g / recipe.servings),
    carbs_g: round1(total.carbs_g / recipe.servings),
    fat_g: round1(total.fat_g / recipe.servings),
    fibre_g: round1(total.fibre_g / recipe.servings),
  };
}

/** Rule breaks for one recipe; an empty list means it passes. */
export function checkRecipe(
  recipe: Pick<RecipeDef, 'meal_type' | 'prep_minutes'>,
  perServing: Nutrition,
): string[] {
  const problems: string[] = [];
  if (recipe.prep_minutes > RECIPE_RULES.maxPrepMinutes) problems.push('prep over 30 minutes');
  if (recipe.meal_type !== 'snack') {
    if (perServing.protein_g < RECIPE_RULES.mainProteinMinG) problems.push('protein under 25 g');
    if (perServing.protein_g > RECIPE_RULES.mainProteinMaxG) problems.push('protein over 35 g');
    if (perServing.fibre_g < RECIPE_RULES.mainFibreMinG) problems.push('fibre under 6 g');
  }
  return problems;
}
