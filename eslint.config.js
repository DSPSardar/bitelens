const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

module.exports = defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    '**/coverage/**',
    '**/.expo/**',
    'apps/mobile/ios/**',
    'apps/mobile/android/**',
    'supabase/functions/**', // Deno code; linted with `deno lint` from Phase 3
  ]),
  expoConfig,
  prettierConfig,
  {
    rules: {
      // TypeScript already checks that imports resolve, including the '@/' alias.
      'import/no-unresolved': 'off',
      'import/no-named-as-default-member': 'off',
    },
  },
]);
