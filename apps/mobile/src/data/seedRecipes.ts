import { recipeNutrition, type Ingredient, type RecipeDef } from '@bitelens/core';
import ingredientsJson from '../../../../supabase/seed/ingredients.json';
import recipesJson from '../../../../supabase/seed/recipes.json';
import type { FoodItem, Recipe } from './types';

/**
 * Bundled copy of the seed recipes, used only by the on-device demo mode. With a backend
 * configured, recipes come from Supabase instead.
 */
const ingredients = ingredientsJson as Ingredient[];
const bySlug = new Map(ingredients.map((i) => [i.slug, i]));

// Same free-tier order as scripts/build-seed.mjs.
const FREE_FIRST = [
  'greek-yogurt-oat-berry-bowl',
  'masoor-daal-with-brown-rice',
  'lighter-chicken-karahi',
  'chicken-burrito-rice-and-bean-bowl',
  'apple-with-peanut-butter',
];

export const seedRecipes: Recipe[] = (recipesJson as RecipeDef[])
  .map((r) => ({
    slug: r.slug,
    title: r.title,
    mealType: r.meal_type,
    servings: r.servings,
    prepMinutes: r.prep_minutes,
    steps: [...r.steps],
    tags: [...r.tags],
    reviewed: r.reviewed,
    imageUrl: r.image_url ?? null,
    sortOrder: 0,
    nutrition: recipeNutrition(r, bySlug),
    ingredients: r.ingredients.map((line) => {
      // recipeNutrition above already threw if an ingredient were missing.
      const ingredient = bySlug.get(line.ingredient) as Ingredient;
      return { name: ingredient.name, grams: line.grams, measure: ingredient.measure };
    }),
  }))
  .sort((a, b) => {
    const rank = (slug: string) =>
      FREE_FIRST.includes(slug) ? FREE_FIRST.indexOf(slug) : FREE_FIRST.length;
    return rank(a.slug) - rank(b.slug);
  })
  .map((r, index) => ({ ...r, sortOrder: index }));

export const seedFoods: FoodItem[] = ingredients.map((i) => ({
  slug: i.slug,
  name: i.name,
  nutrition: {
    kcal: i.kcal,
    protein_g: i.protein_g,
    carbs_g: i.carbs_g,
    fat_g: i.fat_g,
    fibre_g: i.fibre_g,
  },
  measure: i.measure,
}));
