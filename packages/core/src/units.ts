/** Unit conversions. Everything is stored in kg and cm; these are for display and input only. */
export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'ft';

const LB_PER_KG = 2.2046226218;
const CM_PER_IN = 2.54;

export const kgToLb = (kg: number): number => kg * LB_PER_KG;
export const lbToKg = (lb: number): number => lb / LB_PER_KG;

export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalInches = Math.round(cm / CM_PER_IN);
  return { ft: Math.floor(totalInches / 12), inches: totalInches % 12 };
}

export const ftInToCm = (ft: number, inches: number): number => (ft * 12 + inches) * CM_PER_IN;

/** Weight in the user's unit, to one decimal place. */
export function displayWeight(kg: number, unit: WeightUnit): number {
  return Math.round((unit === 'kg' ? kg : kgToLb(kg)) * 10) / 10;
}

/** Weight typed in the user's unit, as kg. */
export const inputWeightToKg = (value: number, unit: WeightUnit): number =>
  unit === 'kg' ? value : lbToKg(value);
