import { fileURLToPath } from 'url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': root,
    },
  },
  test: {
    environment: 'node',
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'rls',
          include: ['tests/rls/**/*.test.ts'],
          setupFiles: ['tests/rls/setup-env.ts'],
          // RLS tests share one test database; keep them strictly sequential.
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'jobs',
          // BullMQ integration tests: need the compose Redis + test database.
          include: ['tests/jobs/**/*.test.ts'],
          setupFiles: ['tests/rls/setup-env.ts'],
          fileParallelism: false,
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['lib/**'],
      thresholds: {
        'lib/mrz/**': {
          branches: 100,
        },
      },
    },
  },
});
