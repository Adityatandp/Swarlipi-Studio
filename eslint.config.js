import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
      '.agents/**',
      'tests/pdf-pagination.test.js',
      'tests/modifiers.test.html',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'tests/**/*.ts'],
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'MemberExpression[property.name=/^(innerHTML|outerHTML)$/][computed=false]',
          message:
            'Direct innerHTML/outerHTML access is banned. Build DOM nodes safely via createElement/createTextNode.',
        },
        {
          selector:
            'MemberExpression[computed=true][property.value=/^(innerHTML|outerHTML)$/]',
          message:
            'Computed innerHTML/outerHTML access is banned. Build DOM nodes safely via createElement/createTextNode.',
        },
        {
          selector: 'CallExpression[callee.property.name="insertAdjacentHTML"]',
          message: 'insertAdjacentHTML is banned. Use safe DOM APIs instead.',
        },
        {
          selector:
            'CallExpression[callee.object.name="document"][callee.property.name=/^(write|writeln)$/]',
          message: 'document.write/writeln is banned.',
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
