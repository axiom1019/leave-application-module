// One ESLint setup for the whole repo (api, web and shared).
// It catches likely bugs; Prettier handles formatting, so the two never argue.
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', 'prisma/migrations/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      // Unused variables are allowed only when their name starts with _ (e.g. _next in Express).
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Always say what type you expect instead of hiding it behind `any`.
      '@typescript-eslint/no-explicit-any': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always'],
    },
  },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // The Apps Script relay: plain JavaScript run by Google, whose services are globals there.
    files: ['gas-relay/src/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        console: 'readonly',
        CacheService: 'readonly',
        ContentService: 'readonly',
        DriveApp: 'readonly',
        MailApp: 'readonly',
        PropertiesService: 'readonly',
        Utilities: 'readonly',
      },
    },
    rules: {
      // doGet, doPost and setup are called by Apps Script, not by this file.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { varsIgnorePattern: '^(doGet|doPost|setup)$', caughtErrors: 'none' },
      ],
      'no-var': 'off',
    },
  },
);
