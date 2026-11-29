import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { en } from './en';

/**
 * All user-facing text lives in `en.ts`. To add Urdu: add `ur.ts` with the same keys, list it
 * in `resources`, and add 'ur' to RTL_LANGUAGES handling in the root layout. Layouts use
 * start/end properties, so they mirror without changes.
 */
export const SUPPORTED = ['en'] as const;
export const RTL_LANGUAGES = ['ur', 'ar'];

const device = getLocales()[0];
const language = SUPPORTED.find((l) => l === device?.languageCode) ?? 'en';
/**
 * Used for date and number formatting. English always uses day-then-month ("4 April"),
 * which reads the same for users in Pakistan, the Gulf, the UK and North America.
 */
export const deviceLocale = language === 'en' ? 'en-GB' : (device?.languageTag ?? 'en-GB');

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: language,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export function useT() {
  return useTranslation().t;
}

export const formatNumber = (n: number): string => new Intl.NumberFormat(deviceLocale).format(n);

export default i18n;
