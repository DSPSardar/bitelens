import { describe, expect, it } from 'vitest';
import { checkRecipe, recipeNutrition } from './nutrition';

const ingredients = new Map([
  ['lentils', { kcal: 350, protein_g: 25, carbs_g: 60, fat_g: 1, fibre_g: 10 }],
  ['oil', { kcal: 900, protein_g: 0, carbs_g: 0, fat_g: 100, fibre_g: 0 }],
]);

describe('recipeNutrition', () => {
  it('sums ingredients and divides by servings', () => {
    const n = recipeNutrition(
      {
        slug: 'daal',
        servings: 2,
        ingredients: [
          { ingredient: 'lentils', grams: 200 },
          { ingredient: 'oil', grams: 10 },
        ],
      },
      ingredients,
    );
    expect(n).toEqual({ kcal: 395, protein_g: 25, carbs_g: 60, fat_g: 6, fibre_g: 10 });
  });

  it('fails loudly on unknown ingredients and zero servings', () => {
    expect(() =>
      recipeNutrition(
        { slug: 'x', servings: 1, ingredients: [{ ingredient: 'saffron', grams: 1 }] },
        ingredients,
      ),
    ).toThrow(/unknown ingredient saffron/);
    expect(() => recipeNutrition({ slug: 'x', servings: 0, ingredients: [] }, ingredients)).toThrow(
      /no servings/,
    );
  });
});

describe('checkRecipe', () => {
  const ok = { kcal: 450, protein_g: 30, carbs_g: 40, fat_g: 12, fibre_g: 8 };

  it('passes a main meal inside the rules', () => {
    expect(checkRecipe({ meal_type: 'dinner', prep_minutes: 30 }, ok)).toEqual([]);
  });

  it('reports each broken rule for main meals', () => {
    expect(
      checkRecipe({ meal_type: 'lunch', prep_minutes: 45 }, { ...ok, protein_g: 20, fibre_g: 3 }),
    ).toEqual(['prep over 30 minutes', 'protein under 25 g', 'fibre under 6 g']);
    expect(
      checkRecipe({ meal_type: 'breakfast', prep_minutes: 10 }, { ...ok, protein_g: 40 }),
    ).toEqual(['protein over 35 g']);
  });

  it('does not apply protein and fibre rules to snacks', () => {
    expect(
      checkRecipe({ meal_type: 'snack', prep_minutes: 5 }, { ...ok, protein_g: 4, fibre_g: 1 }),
    ).toEqual([]);
  });
});
