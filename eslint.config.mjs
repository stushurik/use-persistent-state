// @ts-check
import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { flatConfigs as importX } from 'eslint-plugin-import-x';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import { configs as tsConfigs } from 'typescript-eslint';

export default defineConfig(
  // examples/demo is a separate project with its own dependencies
  { ignores: ['dist', 'coverage', 'node_modules', 'examples/demo'] },
  js.configs.recommended,
  tsConfigs.recommended,
  importX.recommended,
  importX.typescript,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node, ...globals.jest },
    },
    plugins: { 'react-hooks': reactHooks },
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({ alwaysTryTypes: true }),
      ],
    },
    rules: {
      // the classic hook rules; the React Compiler rules of
      // eslint-plugin-react-hooks 7 are not enabled
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // `any` is used on purpose in type constraints such as
      // `Record<string, DataType<any, unknown>>` (see types.ts); the previous
      // react-app config didn't enforce this rule either
      '@typescript-eslint/no-explicit-any': 'off',
      // `ExtraOptions extends object = {}`: `{}` is the identity of `&`
      '@typescript-eslint/no-empty-object-type': [
        'error',
        { allowObjectTypes: 'always' },
      ],
      'no-param-reassign': 'error',
      'no-console': 'warn',
      'import-x/no-unresolved': 'error',
      'import-x/order': [
        'warn',
        {
          groups: [
            'builtin',
            'external',
            'internal',
            'parent',
            'sibling',
            'index',
            'object',
            'type',
          ],
          distinctGroup: true,
          'newlines-between': 'always',
          alphabetize: { order: 'asc' },
        },
      ],
    },
  },
  {
    // tooling config files in CommonJS (jest.config.js, jest.setup.js)
    files: ['**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { ...globals.node, ...globals.jest },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
);
