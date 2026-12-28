import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['packages/**/*.test.ts', 'apps/**/src/**/*.test.ts', 'tests/**/*.test.ts'], testTimeout: 20_000, globalSetup: 'tests/postgres.ts' },
});
