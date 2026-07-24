import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { FlatCompat } from '@eslint/eslintrc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'marketing/**',
      'db/migrations/**',
      'next-env.d.ts',
    ],
  },
  {
    // Hard rule 1: tenant tables are only queried through withTenant().
    // The raw db handle may only be touched by the db layer itself.
    files: ['**/*.ts', '**/*.tsx'],
    ignores: ['db/**', 'tests/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/db/client',
              message:
                'Import withTenant from @/db/with-tenant instead; raw db access on tenant tables bypasses RLS conventions.',
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
