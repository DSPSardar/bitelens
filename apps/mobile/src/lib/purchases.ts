import { Platform } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';

/**
 * Thin wrapper around RevenueCat. Prices always come from the store through RevenueCat and
 * are never hard-coded. When RevenueCat is not available (web, Expo Go without the native
 * module, or no key set) every call degrades to "no offers" instead of crashing.
 */
export interface Offer {
  id: string;
  kind: 'annual' | 'monthly' | 'other';
  title: string;
  priceString: string;
  /** e.g. "3-day free trial", when the store product has one. */
  trialDays: number | null;
  pkg: PurchasesPackage;
}

const apiKey = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  default: undefined,
});

type Sdk = typeof import('react-native-purchases').default;
let sdk: Sdk | null = null;
let configured = false;

function load(): Sdk | null {
  if (!apiKey) return null;
  if (!sdk) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      sdk = (require('react-native-purchases') as { default: Sdk }).default;
    } catch {
      return null;
    }
  }
  return sdk;
}

/** Call after sign-in so RevenueCat's app user id is the account id the webhook expects. */
export async function configurePurchases(userId: string | null): Promise<void> {
  const purchases = load();
  if (!purchases || !apiKey) return;
  try {
    if (!configured) {
      purchases.configure({ apiKey, appUserID: userId });
      configured = true;
    } else if (userId) {
      await purchases.logIn(userId);
    }
  } catch {
    configured = false;
  }
}

export async function getOffers(): Promise<Offer[]> {
  const purchases = load();
  if (!purchases || !configured) return [];
  try {
    const offerings = await purchases.getOfferings();
    return (offerings.current?.availablePackages ?? []).map((pkg) => {
      const intro = pkg.product.introPrice;
      const freeTrial = intro && intro.price === 0;
      const days = freeTrial
        ? intro.periodNumberOfUnits *
          (intro.periodUnit === 'WEEK' ? 7 : intro.periodUnit === 'DAY' ? 1 : 30)
        : null;
      return {
        id: pkg.identifier,
        kind:
          pkg.packageType === 'ANNUAL'
            ? 'annual'
            : pkg.packageType === 'MONTHLY'
              ? 'monthly'
              : 'other',
        title: pkg.product.title,
        priceString: pkg.product.priceString,
        trialDays: days,
        pkg,
      } satisfies Offer;
    });
  } catch {
    return [];
  }
}

export type PurchaseOutcome = 'purchased' | 'cancelled' | 'failed';

export async function buy(offer: Offer): Promise<PurchaseOutcome> {
  const purchases = load();
  if (!purchases) return 'failed';
  try {
    await purchases.purchasePackage(offer.pkg);
    return 'purchased';
  } catch (error) {
    return (error as { userCancelled?: boolean }).userCancelled ? 'cancelled' : 'failed';
  }
}

/** True when an active entitlement was found. */
export async function restore(): Promise<boolean> {
  const purchases = load();
  if (!purchases || !configured) return false;
  try {
    const info = await purchases.restorePurchases();
    return Object.keys(info.entitlements.active).length > 0;
  } catch {
    return false;
  }
}
