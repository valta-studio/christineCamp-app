import react from '@vitejs/plugin-react-swc';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  // The app tsconfig sets `jsx: preserve` for Next's compiler, which Vite's
  // esbuild honours — so it won't transform JSX. The React plugin transpiles
  // the react.email templates (`.tsx`) regardless during tests.
  plugins: [react()],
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
