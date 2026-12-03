import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import angular from 'angular-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import { defineConfig } from 'eslint/config';
import nori from './tools/eslint/import-groups.mjs';

const namedPattern = {
  selector: 'Literal[regex]:not(VariableDeclarator > Literal)',
  message: 'Declare regular expressions as named RegExp constants instead of embedding them in expressions.',
};

const readonlyTemplateState = {
  selector:
    "PropertyDefinition[accessibility='protected'][readonly!=true], PropertyDefinition[accessibility='public'][readonly!=true]",
  message: 'Keep template-facing state in readonly signal fields; derive values with computed().',
};

const rules = {
  'nori/import-groups': 'error',
  // Function-valued fields count as methods in this rule; constructor placement is reviewed manually.
  '@typescript-eslint/member-ordering': ['error', { default: ['signature', 'field', 'method'] }],
  '@typescript-eslint/restrict-template-expressions': ['error', { allowBoolean: true, allowNullish: true, allowNumber: true }],
  '@typescript-eslint/explicit-member-accessibility': [
    'error',
    { accessibility: 'explicit', overrides: { constructors: 'explicit' } },
  ],
  '@typescript-eslint/explicit-function-return-type': ['error', { allowTypedFunctionExpressions: false }],
  '@typescript-eslint/explicit-module-boundary-types': 'error',
  '@typescript-eslint/typedef': [
    'error',
    {
      memberVariableDeclaration: true,
      arrowParameter: true,
      arrayDestructuring: true,
      objectDestructuring: true,
      parameter: true,
      propertyDeclaration: true,
      variableDeclaration: true,
      variableDeclarationIgnoreFunction: false,
    },
  ],
  '@typescript-eslint/no-unused-vars': [
    'error',
    { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
  ],
  '@typescript-eslint/consistent-generic-constructors': ['error', 'type-annotation'],
  '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports', fixStyle: 'inline-type-imports' }],
  '@typescript-eslint/prefer-readonly': 'error',
  '@typescript-eslint/no-inferrable-types': 'off',
  '@typescript-eslint/no-extraneous-class': 'off',
  '@typescript-eslint/no-confusing-void-expression': 'off',
  '@typescript-eslint/unbound-method': 'off',
  'no-restricted-syntax': ['error', namedPattern],
  'padding-line-between-statements': [
    'error',
    { blankLine: 'always', prev: ['const', 'let'], next: '*' },
    { blankLine: 'any', prev: ['const', 'let'], next: ['const', 'let'] },
    { blankLine: 'always', prev: '*', next: ['if', 'for', 'while', 'switch', 'try', 'return'] },
    { blankLine: 'always', prev: ['if', 'for', 'while', 'switch', 'try'], next: '*' },
  ],
  complexity: ['error', 12],
  'max-lines-per-function': ['error', { max: 40, skipBlankLines: true, skipComments: true, IIFEs: true }],
};

export default defineConfig(
  { ignores: ['.angular/**', 'dist/**', 'out/**', 'coverage/**', 'node_modules/**', '**/*.js'] },
  { plugins: { nori } },
  {
    files: ['editor/src/**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      ...rules,
      '@angular-eslint/prefer-host-metadata-property': 'error',
      '@angular-eslint/prefer-inject': 'error',
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/prefer-signal-model': 'error',
      '@angular-eslint/prefer-signals': 'error',
      'no-restricted-syntax': ['error', namedPattern, readonlyTemplateState],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@angular/core',
              importNames: ['ChangeDetectorRef'],
              message: 'Use signals to notify Angular of state changes.',
            },
          ],
        },
      ],
      '@angular-eslint/no-output-on-prefix': 'off',
      '@angular-eslint/no-duplicates-in-metadata-arrays': 'error',
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: 'nori', style: 'camelCase' }],
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'nori', style: 'kebab-case' }],
    },
  },
  {
    files: ['editor/**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
  },
  {
    files: ['electron/src/**/*.ts', 'forge.config.ts', 'tools/**/*.{ts,mts}', 'e2e/**/*.{ts,mts}', 'testing/**/*.ts'],
    extends: [js.configs.recommended, tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules,
  },
  {
    files: ['electron/src/**/*.spec.ts'],
    languageOptions: { parserOptions: { projectService: false, project: './electron/tsconfig.spec.json' } },
  },
  {
    files: ['e2e/specs/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              importNames: ['test', 'expect'],
              message: 'Import test and expect from ../support/console-guard so console errors fail the test.',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      'editor/src/**/*.spec.ts',
      'electron/src/**/*.spec.ts',
      'tools/**/*.spec.mts',
      'e2e/specs/**/*.ts',
      'e2e/desktop/**/*.ts',
    ],
    rules: { 'no-restricted-syntax': ['error', readonlyTemplateState] },
  },
  prettier,
);
