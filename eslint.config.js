// ESLint flat config: Vue 3 + strict TypeScript + the roadmap's layer boundaries
// (02-TARGET-ARCHITECTURE §3, §6). A boundary violation is a lint error: fix the design, not the rule.
import pluginVue from 'eslint-plugin-vue';
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript';
import skipFormatting from 'eslint-config-prettier';

const restrict = (patterns, paths = []) => ['error', { patterns, paths }];
const noAxios = { name: 'axios', message: 'Only platform/http and features/*/api may use axios.' };
const noMocks = { group: ['@/mocks', '@/mocks/*'], message: 'Production code must not import mocks/.' };
// ADR-014: main data loads only on an explicit Search / Generate, through platform/query/search.
const noAutoReload = {
  name: '@tanstack/vue-query',
  importNames: ['useQueryClient', 'keepPreviousData'],
  message:
    'ADR-014: load main data with useSearchQuery (@/platform/query/search). Prefetching, refetching or keeping previous data from a page is not allowed.',
};
const noFeatureInternals = {
  group: ['@/features/*/*'],
  message: "Import another feature only through its public index ('@/features/<name>').",
};

export default defineConfigWithVueTs(
  {
    name: 'app/ignores',
    ignores: [
      'dist/**',
      'coverage/**',
      'storybook-static/**',
      'node_modules/**',
      'tests/fixtures/**',
      'public/vendor/**',
    ],
  },
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.strictTypeChecked,
  {
    name: 'app/typescript',
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      'vue/no-v-html': 'error',
      // Typed optional props are already `undefined` when absent, and exactOptionalPropertyTypes
      // forbids `undefined` defaults, so this rule could only be satisfied by inventing values.
      'vue/require-default-prop': 'off',
      'vue/component-api-style': ['error', ['script-setup']],
      'vue/block-lang': ['error', { script: { lang: 'ts' } }],
      'no-restricted-globals': ['error', 'localStorage', 'sessionStorage'],
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true, argsIgnorePattern: '^_' }],
    },
  },
  {
    name: 'tests',
    files: ['tests/**/*.ts'],
    // Tests mount small inline host components next to each other.
    rules: { 'no-restricted-globals': 'off', 'vue/one-component-per-file': 'off' },
  },
  // ---- layer boundaries ------------------------------------------------------------------------
  {
    name: 'boundaries/src',
    files: ['src/**/*.{ts,vue}'],
    rules: { 'no-restricted-imports': restrict([noMocks, noFeatureInternals], [noAxios]) },
  },
  {
    name: 'data-loading/explicit-search',
    files: ['src/features/**/*.{ts,vue}', 'src/app/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': restrict([noMocks, noFeatureInternals], [noAxios, noAutoReload]),
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'Property[key.name=/^(refetchOnWindowFocus|refetchOnReconnect|refetchOnMount|refetchInterval|refetchIntervalInBackground|placeholderData)$/]',
          message:
            'ADR-014: no automatic loading. Main data uses useSearchQuery; option lists load once (staleTime) and never refetch on their own.',
        },
      ],
    },
  },
  {
    name: 'boundaries/ui',
    files: ['src/ui/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': restrict(
        [
          noMocks,
          { group: ['@/features', '@/features/*'], message: 'ui/ must not depend on features/.' },
          {
            group: ['@/platform/*', '!@/platform/format', '!@/platform/format/*'],
            message: 'ui/ may only use platform/format.',
          },
        ],
        [noAxios],
      ),
    },
  },
  {
    name: 'boundaries/platform',
    files: ['src/platform/**/*.ts'],
    rules: {
      'no-restricted-imports': restrict([
        noMocks,
        {
          group: ['@/features', '@/features/*', '@/ui', '@/ui/*'],
          message: 'platform/ must not depend on features/ or ui/.',
        },
      ]),
    },
  },
  {
    name: 'boundaries/http-and-api-may-use-axios',
    files: ['src/platform/http/**/*.ts', 'src/features/*/api/**/*.ts'],
    rules: { 'no-restricted-imports': restrict([noMocks, noFeatureInternals]) },
  },
  {
    name: 'boundaries/storage-owner',
    files: ['src/platform/auth/storage.ts'],
    rules: { 'no-restricted-globals': 'off' },
  },
  {
    name: 'boundaries/entry-may-load-mocks',
    files: ['src/main.ts', 'src/mocks/**/*.ts'],
    rules: { 'no-restricted-imports': 'off' },
  },
  {
    name: 'tooling',
    files: ['*.config.{js,ts}', 'scripts/**/*.mjs', '.storybook/main.ts', 'tests/browser/**/*.ts'],
    extends: [vueTsConfigs.disableTypeChecked],
  },
  skipFormatting,
);
