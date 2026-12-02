import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    // Integration tests share one test database, so run files sequentially.
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/db/seed.ts', 'src/db/explain.ts'],
      reporter: ['text', 'json-summary', 'html'],
      // CI fails if coverage drops below these. Lines is the headline number in the README badge.
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 75 },
    },
  },
});
