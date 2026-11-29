# BiteLens

Snap your plate. Know your date.

A mobile app that helps adults lose weight safely: photograph a meal, see its estimated calories,
and see an estimated goal date that updates from real weigh-ins. Built for a global audience: food from any cuisine, and amounts in cups, spoons and pieces, never grams.

## Live demo

**[Open the web demo](https://dspsardar.github.io/bitelens/)** — best viewed on a phone, or in a
narrow browser window. It runs in demo mode: nothing is sent to a server, your answers stay in
your own browser, and the photo scan shows a labelled sample result instead of a real AI estimate.

| Your date                                                     | Today                                                          | Cooking mode                                                    | Progress (dark mode)                                                |
| ------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Estimated goal date screen](docs/screenshots/your-date.jpg) | ![Today screen with calories left](docs/screenshots/today.jpg) | ![Step-by-step cooking mode](docs/screenshots/cooking-mode.jpg) | ![Progress screen in dark mode](docs/screenshots/progress-dark.jpg) |

Food photos are stock photos from Unsplash, chosen to look like each dish; see
[docs/PHOTO_CREDITS.md](docs/PHOTO_CREDITS.md).

## Layout

| Path            | What                                                                            |
| --------------- | ------------------------------------------------------------------------------- |
| `apps/mobile`   | Expo (React Native) app, Expo Router, TypeScript strict                         |
| `packages/core` | Pure logic, no I/O: calorie engine and safety rules, planner, nutrition, limits |
| `supabase`      | Migrations, row-level security, seed data, Edge Functions, RLS tests            |
| `supabase/seed` | USDA ingredients and 36 recipes (JSON); `seed.sql` is generated from them       |
| `scripts`       | Seed builder and consistency checks                                             |
| `docs`          | Decisions, later ideas, legal drafts, store listing, release checklist          |

## Requirements

- Node 24 or newer, pnpm 10
- Expo Go on a phone, or Xcode / Android Studio for a simulator
- For backend work: Supabase CLI, Deno, and a local PostgreSQL (for `pnpm test:rls`)

## Run

```bash
pnpm install
pnpm dev          # starts Expo; scan the QR code with Expo Go, or press w for web
```

With no `.env`, the app runs in **demo mode**: data stays on the device, recipes come from the
bundled seed, and the scan screen offers a labelled sample result. To use a real backend, copy
`.env.example` to `apps/mobile/.env` and fill it in (see `docs/RELEASE.md`).

Purchases and Apple sign-in need a development build (`eas build --profile development`); they do
not work in Expo Go or on web.

## Test

```bash
pnpm lint
pnpm typecheck
pnpm test           # Vitest with coverage for packages/core (95% threshold)
pnpm test:rls       # RLS tests on a throwaway local Postgres
pnpm check:sync     # scan schema is identical in core and the Edge Functions
pnpm check:strings  # every text key used by a screen exists
pnpm format:check
```

CI (`.github/workflows/ci.yml`) runs all of these on every push and pull request.
End-to-end flows for Maestro are in `apps/mobile/.maestro`.

## Seed data

Edit `supabase/seed/ingredients.json` or `recipes.json`, then:

```bash
pnpm seed:build     # regenerates supabase/seed.sql
pnpm test           # re-checks every recipe against the rules
```

Ingredient values come from USDA FoodData Central and each row keeps its FDC ID. Recipe nutrition
is never typed in: the database view `recipe_nutrition` and `packages/core` both compute it.

## Deploy

See `docs/RELEASE.md` for the full checklist. In short: `supabase db push`, load `seed.sql`, set
the function secrets, `supabase functions deploy`, then build the app with EAS.

## Status

All phases are written. Checked on this machine: core tests, RLS tests, type-check, lint, and the
app's main flows on web in demo mode. Not yet run, because they need accounts or devices: real
photo scans, sandbox purchases, sign-in against a real Supabase project, Maestro flows, and
builds on iOS and Android. `docs/RELEASE.md` lists each one.
