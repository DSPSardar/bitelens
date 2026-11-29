# Release checklist

Work down the list. "Owner" items need accounts or people only the owner can supply.

## 1. Accounts and services (owner)

- [ ] Apple Developer account and Google Play developer account
- [ ] Trademark and store-name check for "BiteLens"; confirm the bundle ID `com.bitelens.app`
      (set in `apps/mobile/app.json`) or change it **before** the first store build
- [ ] Supabase project (choose the region with the privacy reviewer)
- [ ] Anthropic API key
- [ ] RevenueCat account; PostHog account
- [ ] Registered dietitian to review the 36 recipes
- [ ] Legal review of `docs/PRIVACY.md` and `docs/TERMS.md`

## 2. Backend

- [ ] `supabase link --project-ref <ref>` then `supabase db push` (applies `supabase/migrations`)
- [ ] Load the seed: run `supabase/seed.sql` once against the project (SQL editor or `psql`)
- [ ] `pnpm test:rls` passes locally; then repeat the A/B check against the real project with two test accounts
- [ ] Auth providers: enable Email, Apple and Google in Supabase; add the redirect URL `bitelens://auth-callback`
- [ ] Secrets: `supabase secrets set ANTHROPIC_API_KEY=… ANTHROPIC_MODEL=… REVENUECAT_WEBHOOK_SECRET=…`
- [ ] `supabase functions deploy scan-meal delete-account` and
      `supabase functions deploy revenuecat-webhook --no-verify-jwt`
- [ ] Confirm the `meal-photos` bucket is private

## 3. Photo scan (Phase 3 check, not yet run)

- [ ] Collect 10 test photos of desi meals (daal, karahi, biryani, chapati, nihari and mixed plates) and 2 non-food photos
- [ ] Each desi photo returns valid JSON with correctly named dishes; non-food returns an empty list with a note
- [ ] Compare estimates with weighed portions; adjust `supabase/functions/scan-meal/prompt.ts` if oil is under-counted
- [ ] Third scan in a day on a free account is refused by the server (429), not only by the app
- [ ] Check cost per scan for the chosen `ANTHROPIC_MODEL`

## 4. Subscriptions (Phase 6 check, not yet run)

- [ ] Create products in App Store Connect and Google Play: monthly, and annual with a 3-day free trial
- [ ] RevenueCat: add both apps, the products, one offering with a monthly and an annual package, one entitlement
- [ ] RevenueCat webhook → `https://<project>.functions.supabase.co/revenuecat-webhook` with header
      `Authorization: Bearer <REVENUECAT_WEBHOOK_SECRET>`
- [ ] Sandbox purchase on iOS and on Android: paywall shows store prices, purchase unlocks Pro
      (the `subscriptions` row turns `pro`), restore works, expiry returns the account to free
- [ ] Set `EXPO_PUBLIC_TERMS_URL` and `EXPO_PUBLIC_PRIVACY_URL` to the published pages

## 5. Content

- [ ] Dietitian review: set `reviewed = true` only for recipes that are signed off
- [ ] Review the paneer entry (USDA survey data lists it with more carbohydrate and less protein than typical paneer)
- [ ] Food photos: stock photos from Unsplash are in place (`docs/PHOTO_CREDITS.md`). Twelve are approximate
      matches; replace them, ideally with photos of the recipes as cooked, before launch
- [ ] Final app icon and splash (the current ones in `apps/mobile/assets` are placeholders)

## 6. App build

- [ ] Fill `apps/mobile/.env` from `.env.example`
- [ ] `npx eas-cli@latest build --profile development` for a development build (RevenueCat and
      Apple sign-in do not work in Expo Go)
- [ ] Install Maestro and run `maestro test apps/mobile/.maestro` against a demo-mode build (flows are written but not yet run)
- [ ] Manual pass on a small phone and a large phone, light and dark mode, with large text and a screen reader
- [ ] Analytics: confirm events arrive in PostHog and contain no weight, health or photo data

## 7. Store submission

- [ ] Listing text from `docs/STORE_LISTING.md`; screenshots listed there
- [ ] App Store privacy "nutrition label" and Google Play Data safety form, from `docs/PRIVACY.md`
- [ ] Review notes for Apple: where account deletion is (Settings → Delete my account), a test account,
      and that the app gives general information, not medical advice
- [ ] `eas build --profile production` then `eas submit`

## Marketing claims

- [ ] The welcome screen says "The most effective desi recipes for weight loss". This is a claim, and it
      was added at the owner's request against the spec's rule 7 (no text that promises a result). Have the
      legal reviewer and the dietitian approve it, or change it, before store submission: Apple and Google
      can reject health apps for unsupported claims. The line is `welcome.points.recipes` in
      `apps/mobile/src/i18n/en.ts`.

## Safety rules to re-check before every release

Each is enforced in `packages/core` and covered by tests (`pnpm test`):

1. Under 18: no plan 2. Pregnant or breastfeeding: no plan, logging only 3. Floor 1,200 / 1,500 kcal
2. Never more than 1.0 kg a week 5. Goal BMI 18.5 or higher 6. Doctor note needs a tap
3. Dates are a range and say "estimated" 8. AI figures say "estimate" and can be edited
4. Disclaimer in onboarding and Settings 10. Account deletion in the app
