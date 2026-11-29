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
