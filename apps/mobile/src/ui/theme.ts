import { useColorScheme } from 'react-native';

/**
 * Design tokens. Calm, lots of white space, one accent colour, large numbers.
 * All text/background pairs below meet WCAG AA (4.5:1 for body text).
 */
const light = {
  bg: '#FAFAF7',
  surface: '#FFFFFF',
  sunken: '#F0F1EC',
  text: '#14201B',
  muted: '#55615B', // 6.3:1 on bg
  border: '#DDE0D8',
  accent: '#0B6E4F', // 6.3:1 on white
  onAccent: '#FFFFFF',
  accentSoft: '#E3F1EB',
  warn: '#8A4B00', // 6.6:1 on warnSoft
  warnSoft: '#FFF1DC',
  danger: '#A4262C',
};

const dark: typeof light = {
  bg: '#0F1513',
  surface: '#18201D',
  sunken: '#202A26',
  text: '#F1F5F2',
  muted: '#A9B5AF', // 8.6:1 on bg
  border: '#2E3A35',
  accent: '#5AD1A6', // 9.6:1 on bg
  onAccent: '#06241A',
  accentSoft: '#173529',
  warn: '#FFC680',
  warnSoft: '#3A2A12',
  danger: '#FF9A9E',
};

export type Colors = typeof light;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;
/** Minimum touch target (spec section 9). */
export const TOUCH = 44;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}
