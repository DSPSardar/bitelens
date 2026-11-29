import { describe, expect, it } from 'vitest';
import { needsCheck, parseScanResult, scaleItem, totalCalories, type ScanItem } from './scan';

const karahi: ScanItem = {
  name: 'Chicken karahi',
  portion_grams: 250,
  portion_text: 'about 1 cup',
  calories: 410,
  protein_g: 32,
  carbs_g: 8,
  fat_g: 27,
  confidence: 0.72,
};

describe('parseScanResult', () => {
  it('accepts the shape from the spec', () => {
    const r = parseScanResult({
      items: [karahi],
      total_calories: 410,
      notes: 'Oil amount is hard to see; estimate may be low.',
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.items[0]?.name).toBe('Chicken karahi');
  });

  it('accepts items without the home-measure text and fills it in as empty', () => {
    const { portion_text: _text, ...specShape } = karahi;
    const r = parseScanResult({ items: [specShape], total_calories: 410, notes: '' });
    expect(r.ok && r.data.items[0]?.portion_text).toBe('');
  });

  it('accepts an empty list for a non-food photo', () => {
    const r = parseScanResult({ items: [], total_calories: 0, notes: 'This is not food.' });
    expect(r).toEqual({
      ok: true,
      data: { items: [], total_calories: 0, notes: 'This is not food.' },
    });
  });

  it('recomputes the total from the items', () => {
    const r = parseScanResult({
      items: [karahi, { ...karahi, calories: 120 }],
      total_calories: 1,
      notes: '',
    });
    expect(r.ok && r.data.total_calories).toBe(530);
  });

  it('rejects wrong shapes with a readable error', () => {
    expect(parseScanResult(null).ok).toBe(false);
    expect(parseScanResult({ items: [] }).ok).toBe(false);
    const bad = parseScanResult({
      items: [{ ...karahi, confidence: 3 }],
      total_calories: 1,
      notes: '',
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toContain('items.0.confidence');
    expect(
      parseScanResult({ items: [{ ...karahi, calories: -5 }], total_calories: 1, notes: '' }).ok,
    ).toBe(false);
    expect(
      parseScanResult({ items: [{ ...karahi, name: '  ' }], total_calories: 1, notes: '' }).ok,
    ).toBe(false);
  });
});

describe('confirm screen helpers', () => {
  it('flags low confidence under 0.5', () => {
    expect(needsCheck({ confidence: 0.49 })).toBe(true);
    expect(needsCheck({ confidence: 0.5 })).toBe(false);
  });

  it('scales an item with the portion slider', () => {
    expect(scaleItem(karahi, 1.5)).toMatchObject({
      portion_grams: 375,
      calories: 615,
      protein_g: 48,
      fat_g: 40.5,
    });
    expect(scaleItem(karahi, 0.5).calories).toBe(205);
  });

  it('keeps the slider between 50% and 200%', () => {
    expect(scaleItem(karahi, 0.1).calories).toBe(205);
    expect(scaleItem(karahi, 9).calories).toBe(820);
  });

  it('sums calories', () => {
    expect(totalCalories([karahi, { calories: 89.6 }])).toBe(500);
    expect(totalCalories([])).toBe(0);
  });
});
