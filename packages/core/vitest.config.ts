import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      reporter: ['text', 'lcov'],
      // Spec section 13, Phase 1: coverage of packages/core is at least 95%.
      thresholds: { lines: 95, functions: 95, branches: 95, statements: 95 },
    },
  },
});
