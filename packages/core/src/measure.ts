/**
 * Kitchen measures. Most people have no kitchen scale, so the app never shows grams for
 * food amounts: it shows cups, spoons and pieces. Grams are still stored and used for the
 * nutrition maths.
 */
export interface KitchenMeasure {
  /** Singular quantity phrase shown after the ingredient name, e.g. "cup", "medium", "clove". */
  one: string;
  /** Plural phrase, e.g. "cups", "medium", "cloves". */
  many: string;
  /** Grams of this ingredient in one unit. */
  grams: number;
}

export interface KitchenAmount {
  /** What the user reads: "1½ cups", "2 tbsp", "a pinch", "¾ medium". */
  text: string;
  /** The grams that text stands for, so tests can check it stays close to the real amount. */
  grams: number;
}

const TBSP_PER_CUP = 16;
const TSP_PER_TBSP = 3;
/** The fractions a home cook can judge by eye. */
const PARTS: readonly (readonly [number, string])[] = [
  [0, ''],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [1, ''],
];

/**
 * Rounds to something sayable. Small amounts use quarters and thirds so the amount shown
 * stays close to the real one; larger amounts use halves, and big counts whole numbers.
 */
function sayable(quantity: number, one: string, many: string): { text: string; value: number } {
  let whole = Math.floor(quantity);
  let part = '';
  let value: number;
  if (quantity > 10) {
    whole = Math.round(quantity);
    value = whole;
  } else if (quantity > 3) {
    value = Math.round(quantity * 2) / 2;
    whole = Math.floor(value);
    part = value > whole ? '½' : '';
  } else {
    const rest = quantity - whole;
    let best = PARTS[0] as readonly [number, string];
    for (const candidate of PARTS) {
      if (Math.abs(candidate[0] - rest) < Math.abs(best[0] - rest)) best = candidate;
    }
    if (best[0] === 1) whole += 1;
    else part = best[1];
    value = whole + (best[0] === 1 ? 0 : best[0]);
    if (value === 0) {
      part = '¼';
      value = 1 / 4;
    }
  }
  return { text: `${whole > 0 ? whole : ''}${part} ${value > 1 ? many : one}`, value };
}

/**
 * Cups, tablespoons and teaspoons, moving to whichever of the three reads most naturally:
 * "1½ tsp" not "½ tbsp", "2½ tbsp" not "7½ tsp", "¼ cup" not "4 tbsp".
 */
function spoons(unit: 'cup' | 'tbsp' | 'tsp', quantity: number, unitGrams: number): KitchenAmount {
  if (unit === 'cup' && quantity < 0.2) {
    return spoons('tbsp', quantity * TBSP_PER_CUP, unitGrams / TBSP_PER_CUP);
  }
  if (unit === 'tbsp' && quantity < 0.9) {
    return spoons('tsp', quantity * TSP_PER_TBSP, unitGrams / TSP_PER_TBSP);
  }
  if (unit === 'tbsp' && quantity >= 4) {
    return spoons('cup', quantity / TBSP_PER_CUP, unitGrams * TBSP_PER_CUP);
  }
  if (unit === 'tsp' && quantity >= 3) {
    return spoons('tbsp', quantity / TSP_PER_TBSP, unitGrams * TSP_PER_TBSP);
  }
  if (unit === 'tsp' && quantity < 0.2) return { text: 'a pinch', grams: quantity * unitGrams };
  const said = sayable(quantity, unit, unit === 'cup' ? 'cups' : unit);
  return { text: said.text, grams: said.value * unitGrams };
}

/** An amount in grams as something measurable at home, with the grams the wording stands for. */
export function kitchenAmountDetail(grams: number, measure: KitchenMeasure): KitchenAmount {
  const quantity = grams / measure.grams;
  const unit = measure.one.trim().toLowerCase();
  if (unit === 'cup' || unit === 'tbsp' || unit === 'tsp') {
    return spoons(unit, quantity, measure.grams);
  }
  // Whole things: an onion, a slice, a fillet.
  const said = sayable(quantity, measure.one, measure.many);
  return { text: said.text, grams: said.value * measure.grams };
}

/** "1½ cups", "2 tbsp", "a pinch", "¾ medium", "3 cloves". Never grams. */
export function kitchenAmount(grams: number, measure: KitchenMeasure): string {
  return kitchenAmountDetail(grams, measure).text;
}

/** The unit word for a quantity: "cup" for 1 or less, "cups" for more. */
export function unitWord(quantity: number, measure: Pick<KitchenMeasure, 'one' | 'many'>): string {
  return quantity > 1 ? measure.many : measure.one;
}

/** Grams for a number of kitchen units, for manual entry. */
export function gramsFor(quantity: number, measure: KitchenMeasure): number {
  return quantity * measure.grams;
}
