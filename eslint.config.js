import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import unicorn from 'eslint-plugin-unicorn'
import { defineConfig, globalIgnores } from 'eslint/config'
import { readFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { portsForPortLane } from './tooling/ports.mjs'

const laneZeroPorts = Object.values(portsForPortLane(0))

// Standard web types preserve the existing Headers contract and UTF-8/UUID/URL capabilities.
// Their ambient declarations must not grant shared production access to a browser or Node runtime.
const sharedRuntimeGlobals = new Set([
  ...Object.keys(globals.es2023),
  'crypto',
  'TextEncoder',
  'URL',
])
const forbiddenSharedGlobals = [
  ...Object.keys({ ...globals.browser, ...globals.node }).filter(
    (name) => !sharedRuntimeGlobals.has(name)
  ),
  // Passing or destructuring the entire global object would bypass named capability restrictions.
  'globalThis',
]

const sharedTestFiles = [
  'packages/shared/src/**/*.{test,spec}.{ts,tsx,mts,cts}',
  'packages/shared/src/**/__tests__/**/*.{ts,tsx,mts,cts}',
  'packages/shared/tests/**/*.{ts,tsx,mts,cts}',
]
// `@/` maps only to src/, so it cannot name a repository file outside it. These files read one,
// and each may import only the specifiers listed against it.
const parentImportAllowances = {
  'apps/frontend/src/data/buildInfo.ts': ['../../../../package.json'],
  'apps/frontend/src/test/generateDocumentationComponentId.test.ts': [
    '../../../../docs-src/.vitepress/generateDocumentationComponentId.mts',
    '../../../../docs-src/.vitepress/config.mts',
  ],
}

const inlineTypeImportGuard = {
  selector: "ImportSpecifier[importKind='type']",
  message: 'Use a separate `import type` declaration for type-only imports.',
}

const recordGuard = {
  selector:
    'FunctionDeclaration[id.name=/^is(Unknown)?Record$/], VariableDeclarator[id.name=/^is(Unknown)?Record$/]',
  message:
    'Import isRecord from @capacitylens/shared/lib/isRecord instead of defining another copy.',
}

/**
 * Rejects parent-relative app module specifiers (`..` or `../…`) in static imports, `import()`,
 * `import("…")` types and Vitest module calls, except the exact specifiers listed. `/` is written
 * as `\x2F` because selector regexes cannot contain a slash.
 */
function parentImportRules(allowedSpecifiers) {
  const allowed = allowedSpecifiers.map((specifier) =>
    specifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  )
  const lookahead = allowed.length ? `(?!(?:${allowed.join('|')})$)` : ''
  const regex = `^${lookahead}\\.\\.(?:/|$)`.replaceAll('/', '\\x2F')
  const message =
    "Import from another folder with `@/…`; use `./` only within the importing file's folder."
  const vitestModuleCall =
    "CallExpression[callee.object.name='vi'][callee.property.name=/^(mock|doMock|unmock|doUnmock|importActual|importMock)$/]"
  return {
    'no-restricted-imports': ['error', { patterns: [{ regex, message }] }],
    'no-restricted-syntax': [
      'error',
      recordGuard,
      inlineTypeImportGuard,
      { selector: `ImportExpression > Literal.source[value=/${regex}/]`, message },
      { selector: `TSImportType[source.value=/${regex}/]`, message },
      {
        selector: `${vitestModuleCall} > Literal.arguments:first-child[value=/${regex}/]`,
        message,
      },
    ],
  }
}

const gitIgnoredPaths = readFileSync(new URL('.gitignore', import.meta.url), 'utf8')
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#') && !line.startsWith('!'))
  .map((line) => line.replace(/^\//, '').replace(/\/$/, '/**'))

/** Defines repository lint policies with runtime and TypeScript boundaries scoped to their owning packages. */
export default defineConfig([
  globalIgnores([
    ...gitIgnoredPaths,
    '**/dist/**',
    '**/coverage/**',
    'playwright-report',
    'test-results',
    '**/node_modules',
    // Paraglide generates this runtime from committed sources, so linting skips it.
    'apps/frontend/src/paraglide',
    'reports',
    // Lint the guarded VitePress config; the remaining documentation tree is prose.
    'docs',
    'docs-src/**/*',
    '!docs-src/.vitepress/',
    '!docs-src/.vitepress/config.mts',
    'scripts/docs/docs-lightbox.js',
    'scripts/docs/docs-standalone.mjs',
  ]),

  // Authored JavaScript shares a baseline, but runtime globals belong to its execution environment.
  {
    files: ['**/*.{js,jsx,mjs,cjs}'],
    extends: [js.configs.recommended],
  },
  {
    files: ['**/*.{js,jsx,mjs,cjs}'],
    ignores: ['apps/frontend/public/**'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/frontend/public/**/*.{js,jsx,mjs,cjs}'],
    languageOptions: { globals: globals.browser },
  },

  {
    files: ['**/*.jsx'],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
  },

  // Baseline for every TS file in every package (web, shared, server).
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { parserOptions: { tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports',
          disallowTypeAnnotations: false,
        },
      ],
      'no-restricted-syntax': ['error', inlineTypeImportGuard],
    },
  },

  {
    files: ['e2e/**/*.spec.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'browser',
          property: 'newContext',
          message:
            'Use the page-error-observing fixture instead of calling browser.newContext() directly.',
        },
      ],
    },
  },
  {
    files: [
      'apps/frontend/vite.config.ts',
      'playwright.config.ts',
      'scripts/dev/dev-fullstack.mjs',
      'scripts/e2e/serve-dist.mjs',
      'docs-src/.vitepress/config.mts',
      'e2e/authTestKit.ts',
      'apps/backend/scripts/e2e_server.mjs',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        inlineTypeImportGuard,
        ...laneZeroPorts.map((port) => ({
          selector: `Literal[value=${port}]`,
          message: `Do not hardcode lane-0 port ${port}. Derive it from tooling/ports.mjs.`,
        })),
      ],
    },
  },

  // React/Fast-Refresh rules and browser globals apply only to the web app; shared/ and
  // server/ stay DOM-free.
  {
    files: ['apps/frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },

  // Node packages: Node globals (process, etc.).
  {
    files: ['apps/backend/**/*.ts', ...sharedTestFiles, 'packages/shared/vitest.config.ts'],
    languageOptions: { globals: globals.node },
  },

  {
    // Type-aware linting for the app source only (it's the code in the web tsconfig
    // project; e2e/config/other-package files aren't, and don't need these rules).
    files: ['apps/frontend/src/**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Require promises to be awaited, handled or explicitly discarded, and reject promises used where synchronous values are expected.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unnecessary-boolean-literal-compare': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/prefer-nullish-coalescing': 'error',
      '@typescript-eslint/restrict-template-expressions': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },

  // These paths belong to their package's TypeScript project, including operational server scripts.
  // Root configuration files and JavaScript tooling retain the untyped baseline above.
  {
    files: [
      'packages/shared/src/**/*.{ts,tsx,mts,cts}',
      'packages/shared/tests/**/*.{ts,tsx,mts,cts}',
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unnecessary-boolean-literal-compare': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/prefer-nullish-coalescing': 'error',
      '@typescript-eslint/restrict-template-expressions': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },

  {
    files: ['packages/shared/src/**/*.{ts,tsx,mts,cts}'],
    ignores: sharedTestFiles,
    rules: {
      'no-restricted-globals': [
        'error',
        { globals: forbiddenSharedGlobals, checkGlobalObject: true },
      ],
      'no-restricted-imports': ['error', { paths: builtinModules, patterns: ['node:*'] }],
    },
  },

  // The date-fns barrels load every function and every locale: about three seconds for each test
  // file that reaches them.
  {
    files: [
      'apps/frontend/src/**/*.{ts,tsx}',
      'packages/shared/src/**/*.{ts,tsx,mts,cts}',
      'packages/shared/tests/**/*.{ts,tsx,mts,cts}',
    ],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: ['date-fns', 'date-fns/locale'].map((name) => ({
            name,
            allowTypeImports: true,
            message:
              'Import each function or locale from its own path, such as date-fns/format or date-fns/locale/en-GB.',
          })),
        },
      ],
    },
  },

  // Apply this rule to authored production code.
  {
    files: ['apps/frontend/src/**/*.{ts,tsx}', 'packages/shared/src/**/*.{ts,tsx,mts,cts}'],
    ignores: ['**/*.{test,spec}.{ts,tsx,mts,cts}', '**/__tests__/**/*.{ts,tsx,mts,cts}'],
    rules: { '@typescript-eslint/no-unnecessary-type-assertion': 'error' },
  },

  // One record guard for the whole tree: shared/src/lib/isRecord.ts.
  {
    files: [
      'apps/frontend/src/**/*.{ts,tsx}',
      'packages/shared/src/**/*.{ts,tsx,mts,cts}',
      'packages/shared/tests/**/*.{ts,tsx,mts,cts}',
    ],
    ignores: ['packages/shared/src/lib/isRecord.ts'],
    rules: {
      'no-restricted-syntax': ['error', recordGuard, inlineTypeImportGuard],
    },
  },

  // App imports that leave the importing file's folder use `@/…`; `./` stays within a folder.
  // These blocks restate the record guard because a later no-restricted-syntax replaces it.
  { files: ['apps/frontend/src/**/*.{ts,tsx}'], rules: parentImportRules([]) },
  ...Object.entries(parentImportAllowances).map(([file, allowed]) => ({
    files: [file],
    rules: parentImportRules(allowed),
  })),

  // The e2e harness modules start and stop servers, so an unhandled promise there leaves a run
  // hanging or failing without its cause.
  {
    files: ['tooling/**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: ['./tsconfig.e2e.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },

  // Colocated shared tests use Node; production resolves through the pure package project.
  {
    files: sharedTestFiles,
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: ['./packages/shared/tsconfig.test.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // Rules the backend inherits from the AdonisJS preset, applied here so the three packages read
  // the same way. `curly` is `multi-line` rather than the preset's `all`: eslint-config-prettier
  // turns the preset's own `curly` off, and one-line guard clauses stay, as the Google TypeScript
  // style guide allows. `eqeqeq` ignores null because `!= null` deliberately covers both absences:
  // in-memory lookups return undefined and database lookups return null.
  {
    files: [
      'apps/frontend/src/**/*.{ts,tsx}',
      'packages/shared/src/**/*.{ts,tsx,mts,cts}',
      'packages/shared/tests/**/*.{ts,tsx,mts,cts}',
    ],
    // The shadcn primitives are registry-owned text pinned by `pnpm run check:ui`; they are not
    // hand-edited to satisfy repository rules.
    ignores: ['apps/frontend/src/components/ui/**'],
    plugins: { unicorn },
    rules: {
      'curly': ['error', 'multi-line'],
      'eqeqeq': ['error', 'always', { null: 'ignore' }],
      'one-var': ['error', 'never'],
      // ignoreOnInitialization keeps `const row = requireValue(rows.find((row) => …))`, where the
      // inner name only exists while the outer binding is being created.
      '@typescript-eslint/no-shadow': ['error', { ignoreOnInitialization: true }],
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'variable',
          format: ['camelCase', 'UPPER_CASE', 'PascalCase'],
          leadingUnderscore: 'allow',
        },
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'class', format: ['PascalCase'] },
        {
          selector: 'interface',
          format: ['PascalCase'],
          custom: { regex: '^I[A-Z]', match: false },
        },
      ],
      'unicorn/no-await-expression-member': 'error',
      'unicorn/no-for-loop': 'error',
      'unicorn/no-instanceof-builtins': 'error',
      'unicorn/prefer-module': 'error',
      'unicorn/prefer-node-protocol': 'error',
      'unicorn/prefer-number-properties': 'error',
    },
  },

  // Source-owned shadcn primitives are checked in and maintained here. They
  // legitimately co-export non-component values (variant maps, etc.), which
  // trips the Fast-Refresh rule; turn it off for these primitives only.
  {
    files: ['apps/frontend/src/components/ui/**'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },

  // `{ id: id }` is written `{ id }` everywhere this configuration lints.
  {
    ignores: ['apps/frontend/src/components/ui/**'],
    rules: { 'object-shorthand': ['error', 'properties'] },
  },
])
