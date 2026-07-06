// @ts-check
import js from '@eslint/js';
import importPlugin from 'eslint-plugin-import';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Node scripts (scaffolder etc.) — declare Node globals.
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: { console: 'readonly', process: 'readonly', URL: 'readonly' },
    },
  },
  {
    // Boundary rule (PLAN.md §2.1) — do not weaken to make a change easier.
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    plugins: { import: importPlugin },
    settings: {
      'import/resolver': { typescript: true },
    },
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            {
              target: './src/shell',
              from: './src/games',
              message:
                'Shell must not import from game folders. Discovery goes through src/platform/registry.ts (import.meta.glob).',
            },
            {
              target: './src/main.ts',
              from: './src/games',
              message: 'Boot code must not import from game folders.',
            },
            {
              target: './src/platform',
              from: './src/games',
              message: 'Platform must not depend on games.',
            },
            {
              target: './src/platform',
              from: './src/shell',
              message: 'Platform (the game-facing SDK) must not depend on the shell.',
            },
            {
              target: './src/games',
              from: './src/shell',
              message: 'Games may only import from src/platform/, never the shell.',
            },
            {
              target: './src/games',
              from: './src/main.ts',
              message: 'Games may only import from src/platform/, never boot code.',
            },
            // NOTE (Phase 1): cross-game imports (games/a importing games/b) are not
            // expressible as a simple zone pair; enforce via registry test or custom rule.
          ],
        },
      ],
    },
  },
  prettier,
);
