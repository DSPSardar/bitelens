import { describe, expect, it } from 'vitest';
import {
  gramsFor,
  kitchenAmount,
  kitchenAmountDetail,
  unitWord,
  type KitchenMeasure,
} from './measure';

const cup: KitchenMeasure = { one: 'cup', many: 'cups', grams: 185 };
const tbsp: KitchenMeasure = { one: 'tbsp', many: 'tbsp', grams: 14 };
const tsp: KitchenMeasure = { one: 'tsp', many: 'tsp', grams: 2 };
const onion: KitchenMeasure = { one: 'medium', many: 'medium', grams: 110 };
const clove: KitchenMeasure = { one: 'clove', many: 'cloves', grams: 3 };
const breast: KitchenMeasure = { one: 'large breast', many: 'large breasts', grams: 272 };

describe('kitchenAmount', () => {
  it('shows cups in quarters and thirds', () => {
    expect(kitchenAmount(185, cup)).toBe('1 cup');
    expect(kitchenAmount(92, cup)).toBe('½ cup');
    expect(kitchenAmount(280, cup)).toBe('1½ cups');
    expect(kitchenAmount(46, cup)).toBe('¼ cup');
    expect(kitchenAmount(325, cup)).toBe('1¾ cups');
    expect(kitchenAmount(70, cup)).toBe('⅓ cup');
    expect(kitchenAmount(125, cup)).toBe('⅔ cup');
    expect(kitchenAmount(180, cup)).toBe('1 cup');
    expect(kitchenAmount(550, cup)).toBe('3 cups');
  });

  it('uses half steps for large amounts and whole numbers for big counts', () => {
    expect(kitchenAmount(185 * 3.3, cup)).toBe('3½ cups');
    expect(kitchenAmount(185 * 4.1, cup)).toBe('4 cups');
    expect(kitchenAmount(40, clove)).toBe('13 cloves');
    expect(kitchenAmount(31.5, clove)).toBe('11 cloves');
  });

  it('drops from cups to tablespoons to teaspoons when the amount is tiny', () => {
    expect(kitchenAmount(23, cup)).toBe('2 tbsp');
    expect(kitchenAmount(3, cup)).toBe('¾ tsp');
    expect(kitchenAmount(4, tbsp)).toBe('¾ tsp');
  });

  it('moves up to the spoon or cup that reads most naturally', () => {
    expect(kitchenAmount(15, tsp)).toBe('2½ tbsp');
    expect(kitchenAmount(7, tbsp)).toBe('1½ tsp');
    expect(kitchenAmount(64, tbsp)).toBe('¼ cup');
    expect(kitchenAmount(6, tsp)).toBe('1 tbsp');
  });

  it('shows spoons', () => {
    expect(kitchenAmount(14, tbsp)).toBe('1 tbsp');
    expect(kitchenAmount(21, tbsp)).toBe('1½ tbsp');
    expect(kitchenAmount(2, tsp)).toBe('1 tsp');
    expect(kitchenAmount(1, tsp)).toBe('½ tsp');
    expect(kitchenAmount(5, tsp)).toBe('2½ tsp');
  });

  it('says "a pinch" for very small amounts', () => {
    expect(kitchenAmount(0.2, tsp)).toBe('a pinch');
    expect(kitchenAmount(0.3, tbsp)).toBe('a pinch');
  });

  it('shows whole things in quarters and thirds, never less than a quarter', () => {
    expect(kitchenAmount(110, onion)).toBe('1 medium');
    expect(kitchenAmount(55, onion)).toBe('½ medium');
    expect(kitchenAmount(5, onion)).toBe('¼ medium');
    expect(kitchenAmount(165, onion)).toBe('1½ medium');
    expect(kitchenAmount(190, breast)).toBe('⅔ large breast');
    expect(kitchenAmount(204, breast)).toBe('¾ large breast');
    expect(kitchenAmount(400, breast)).toBe('1½ large breasts');
    expect(kitchenAmount(9, clove)).toBe('3 cloves');
    expect(kitchenAmount(3, clove)).toBe('1 clove');
  });

  it('accepts unit words in any letter case', () => {
    expect(kitchenAmount(92, { ...cup, one: 'Cup' })).toBe('½ cup');
  });

  it('reports the grams the wording stands for', () => {
    expect(kitchenAmountDetail(70, cup).grams).toBeCloseTo(185 / 3, 5);
    expect(kitchenAmountDetail(15, tsp).grams).toBeCloseTo(15, 5);
    expect(kitchenAmountDetail(204, breast).grams).toBe(204);
    expect(kitchenAmountDetail(0.2, tsp).grams).toBeCloseTo(0.2, 5);
  });

  it('never shows grams', () => {
    for (const m of [cup, tbsp, tsp, onion, clove]) {
      for (const g of [0.5, 3, 17, 60, 250, 900])
        expect(kitchenAmount(g, m)).not.toMatch(/\d\s?g\b/);
    }
  });
});

describe('helpers', () => {
  it('converts kitchen units back to grams', () => {
    expect(gramsFor(1.5, cup)).toBe(277.5);
    expect(gramsFor(2, onion)).toBe(220);
  });

  it('picks the singular or plural unit word', () => {
    expect(unitWord(1, cup)).toBe('cup');
    expect(unitWord(0.5, cup)).toBe('cup');
    expect(unitWord(1.5, cup)).toBe('cups');
  });
});
