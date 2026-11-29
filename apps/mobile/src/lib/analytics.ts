import PostHog from 'posthog-react-native';

/** The only events the app sends (spec section 11). */
export type AnalyticsEvent =
  | 'onboarding_started'
  | 'onboarding_step_completed'
  | 'plan_created'
  | 'date_screen_viewed'
  | 'date_shared'
  | 'paywall_viewed'
  | 'trial_started'
  | 'purchase_completed'
  | 'scan_started'
  | 'scan_confirmed'
  | 'scan_edited'
  | 'recipe_viewed'
  | 'weigh_in_logged';

/**
 * The only properties that may be sent. Weight, health flags and photos are never sent:
 * anything not on this list is dropped, so a careless call site cannot leak them.
 */
const ALLOWED_PROPS = new Set(['step', 'source', 'package', 'recipe', 'item_count']);

export type AnalyticsProps = Partial<
  Record<'step' | 'source' | 'package' | 'recipe', string> & { item_count: number }
>;

export function safeProps(props: Record<string, unknown> = {}): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(props)) {
    if (ALLOWED_PROPS.has(key) && (typeof value === 'string' || typeof value === 'number'))
      out[key] = value;
  }
  return out;
}

const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const host = process.env.EXPO_PUBLIC_POSTHOG_HOST;
const client = key
  ? new PostHog(key, { ...(host ? { host } : {}), captureAppLifecycleEvents: false })
  : null;

export function track(event: AnalyticsEvent, props?: AnalyticsProps): void {
  const clean = safeProps(props);
  if (client) client.capture(event, clean);
  else if (__DEV__) console.log(`[analytics] ${event}`, clean);
}

/** Ties events to the account id only. No email, name or health data. */
export function identify(userId: string | null): void {
  if (!client) return;
  if (userId) client.identify(userId);
  else client.reset();
}
