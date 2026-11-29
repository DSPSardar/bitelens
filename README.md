# BiteLens

Snap your plate. Know your date.

A mobile app that helps adults lose weight safely: photograph a meal, see its estimated calories,
and see an estimated goal date that updates from real weigh-ins.

## Layout

| Path            | What                                                           |
| --------------- | -------------------------------------------------------------- |
| `apps/mobile`   | Expo (React Native) app, Expo Router, TypeScript strict        |
| `packages/core` | Pure logic with no I/O: calorie engine, planner (from Phase 1) |
| `supabase`      | Migrations, seed and Edge Functions (from Phase 2)             |
| `docs`          | Decisions, later ideas, legal drafts, release checklist        |

## Requirements

- Node 24 or newer, pnpm 10
- Expo Go on a phone, or Xcode / Android Studio for a simulator
- Supabase CLI (from Phase 2)

## Run

```bash
pnpm install
pnpm dev          # starts Expo; scan the QR code with Expo Go, or press w for web
```

Copy `.env.example` to `.env` and fill it in once the backend exists (Phase 2).

## Test

```bash
pnpm lint
pnpm typecheck
pnpm test         # Vitest with coverage for packages/core (95% threshold)
pnpm format:check
```

CI (`.github/workflows/ci.yml`) runs the same four commands on every push and pull request.

## Deploy

Not set up yet. Backend deploys (Supabase migrations and Edge Functions) arrive in Phase 2, and
store builds (EAS) in Phase 7. See `docs/RELEASE.md` once it exists.

## Status

Phase 0 (setup) complete. See `docs/DECISIONS.md` for choices made along the way.
