# Decisions

Short notes on choices made where the spec was open. Newest at the bottom.

## Phase 0

- **pnpm workspaces, no Turborepo/Nx.** Two packages do not need a task runner.
- **`nodeLinker: hoisted`.** Expo and React Native expect a flat `node_modules`.
- **`packages/core` ships TypeScript source, no build step.** Metro and Vitest both read it
  directly. Add a build only if something outside the monorepo needs it.
- **Expo SDK 58, blank TypeScript template plus Expo Router** rather than the default template,
  to avoid deleting example screens.
- **CI runs Node 24 (`.nvmrc`)**, the LTS line, even though local development also works on newer Node.
- **Edge Functions are excluded from ESLint.** They are Deno code and will use `deno lint` from Phase 3.
- **i18n library is chosen in Phase 2**, when the first real screens are written. Phase 0 has one
  placeholder screen whose two strings come from `@bitelens/core`.
- **No GitHub remote yet.** The CI workflow is committed; its commands were run locally. It will
  run on GitHub once the owner creates or approves a repository.
- **ESLint pinned to 9.** `eslint-config-expo` 58 bundles a React plugin that crashes on ESLint 10.
  Move to 10 when the Expo preset supports it.

## Phase 1 — calorie engine

- **Dates are plain `YYYY-MM-DD` strings** so results never depend on the device time zone.
- **Timeline rounding:** weeks are rounded first, then the 0.8 and 1.2 range is applied. This is
  the only order that gives the spec's "22 weeks, range 18–26".
- **`createPlan` is the only way to get a plan** and refuses in a fixed order: invalid input, under 18,
  pregnant or breastfeeding, current BMI under 18.5, goal not below current weight, goal BMI under
  18.5, doctor acknowledgement missing, no safe deficit.
- **"No safe deficit" refusal (added).** If the calorie floor is above what the person burns, there
  is no deficit to plan with, so no date is shown.
- **Logging-only mode has no calorie target** (pregnancy, low BMI, or the user's choice). The spec
  says "photo logging without a deficit"; showing no target is the simplest safe reading.
- **Onboarding always starts at the standard pace (500 kcal).** The quiz in the spec has no pace
  question; pace can be changed in Settings, which rebuilds the plan through the engine.
- **Re-projection trend:** the latest 7-day average compared with the 7-day average from two weeks
  earlier (first week of the plan if that week has no weigh-ins). A trend under 0.1 kg a week counts
  as flat and pauses the date: smaller changes are scale noise and would give dates years away.

## Phase 2 — backend

- **Columns instead of a `flags` JSON field** on `profiles` (`pregnant_or_breastfeeding`,
  `medical_conditions`), so the database can check the values.
- **Extra tables beyond the spec list:** `subscriptions` (server-side Pro status), `scan_cache`
  (image-hash cache), `app_config` (the one remote config object for limits). `recipes.image_url` and
  `recipes.sort_order` were added for photos and the free-tier order.
- **`goals.daily_target_kcal` cannot be stored below 1,200** (database check), as a second line of
  defence for the calorie floor.
- **RLS tests run on a plain local Postgres** with a small stand-in for Supabase's `auth` and
  `storage` schemas (`supabase/tests`), because Docker is not installed. They prove the policies;
  repeat the A/B check on the real project before launch.
- **Account first appears after the paywall.** The quiz, date and paywall work signed out; answers
  are kept on the device and saved once the account exists.
- **Google sign-in uses Supabase's browser flow**, Apple uses the native sheet.
- **Demo mode (added).** With no Supabase values set, the app stores data on the device and uses
  the bundled seed recipes, so it can be run and tested before the backend exists. It is not a
  production data store.

## Phase 3 — photo scan

- **Official Anthropic SDK in the Edge Function** with structured outputs, so the response always
  has the right shape; the stricter schema then checks ranges, with one retry.
- **The scan schema exists twice** (core and Edge Function) because Deno cannot import the workspace
  package. `pnpm check:sync` fails CI if they differ.
- **Image picker instead of a custom camera screen** (`expo-image-picker`): simpler and works in Expo Go.
- **A failed scan is refunded** and does not use up the daily allowance. A cached photo is free.
- **No server-side model fallback.** If the model declines a photo, the user sees "could not read
  that photo".

## Phase 4 — recipes and planner

- **Ingredient values are copied from USDA FoodData Central** (SR Legacy; paneer from the FNDDS
  survey data). Not in FDC and so left out: jaggery, fresh fenugreek leaves, garam masala blend,
  basmati-specific rice (generic long-grain is used).
- **The planner scales portions** (0.5× to 2× in quarter steps). Fixed recipes cannot hit every
  target from 1,200 to 2,800 kcal within ±5% otherwise.
- **Free recipes are the first five by `sort_order`.**

## Phase 6 — limits

- **Scan limits are enforced on the server** (`take_scan` in the database, called by `scan-meal`).
- **Recipe, planner and re-projection limits are enforced in the app only.** The spec makes recipes
  readable by everyone, and the planner and projection are pure functions that run on the device,
  so there is nothing on the server to refuse. Say if these should move behind the server.
- **Bundle ID `com.bitelens.app` is a placeholder** until the name check is done.

## After v1 build

- **Six recipes added (36 total)** from a web search of dishes commonly recommended for weight loss that
  were missing: sprouted moong chaat, masala grilled fish, daliya khichdi, lauki chana daal, chicken and
  vegetable soup, bhindi masala. Only the dish ideas came from the web; the recipes are written fresh and
  their nutrition is computed from USDA ingredient values like the rest. The sources are lifestyle and
  recipe sites, not clinical evidence.
- **Welcome screen claim "most effective desi recipes for weight loss"** was added at the owner's request.
  It departs from rule 7 and needs sign-off before launch (see RELEASE.md, Marketing claims).
- **Global audience (client request).** The spec targeted South Asian users. The app wording, store listing and
  AI scan prompt are now cuisine-neutral, and twelve international recipes were added. The South Asian
  recipes stay. All recipes remain halal, which excludes nobody; "halal" is no longer in the headline.
- **No grams shown for food amounts (client request).** Most people have no kitchen scale, so recipes, manual
  entry and the scan screen show cups, spoons and pieces. Each ingredient stores how many grams are in one
  home unit (`measure`), from USDA portion data where it exists, otherwise a standard kitchen conversion.
  Grams are still stored and used for the nutrition maths; protein, carbs and fat are still shown in grams
  because that is how nutrition is labelled everywhere.
