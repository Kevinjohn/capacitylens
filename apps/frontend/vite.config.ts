import { defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { fileURLToPath } from 'node:url'
import { parsePort } from '../../scripts/dev/parsePort.mjs'
import { ports, testShare } from '../../packages/tooling/ports.mjs'
import { ENTRY_RAW_LIMIT_KB } from '../../scripts/build/bundleBudget.mjs'
import { isAccountEmail } from '../../packages/shared/src/account/validation.ts'

// Port lane-derived ports keep concurrent worktrees on disjoint service endpoints.
const portLanePorts = ports()
const devApiPort = parsePort(
  process.env.CAPACITYLENS_DEV_API_PORT,
  portLanePorts.dbApi,
  'CAPACITYLENS_DEV_API_PORT'
)
// One Vite config serves several dev servers on different ports (the core app, and the db/auth
// flavours Playwright boots). The service name selects which port lane port this invocation binds,
// so no script has to pass a literal `--port`.
const viteService = process.env.CAPACITYLENS_VITE_SERVICE ?? 'web'
if (!Object.hasOwn(portLanePorts, viteService)) {
  throw new Error(
    `CAPACITYLENS_VITE_SERVICE must name a port lane port; received ${JSON.stringify(viteService)}.`
  )
}
const servicePort = portLanePorts[viteService as keyof typeof portLanePorts]

/** Configures application builds and port-lane-local development, refusing invalid client deployment settings. */
export default defineConfig(({ mode }) => {
  // Scripts load this config from the repository root, so resolve frontend paths from the config file.
  const frontendRoot = fileURLToPath(new URL('.', import.meta.url))
  const fileEnv = loadEnv(mode, frontendRoot, 'VITE_CAPACITYLENS_')
  const clientEnv = (name: 'VITE_CAPACITYLENS_FEEDBACK_MAILTO') =>
    process.env[name] ?? fileEnv[name] ?? ''
  const feedbackAddress = clientEnv('VITE_CAPACITYLENS_FEEDBACK_MAILTO').trim()
  if (feedbackAddress !== '' && !isAccountEmail(feedbackAddress)) {
    throw new Error('VITE_CAPACITYLENS_FEEDBACK_MAILTO must be one valid email address.')
  }

  const e2eCoverageEnabled = process.env.CAPACITYLENS_E2E_COVERAGE === '1'

  return {
    root: frontendRoot,
    build: {
      outDir: '../../dist',
      emptyOutDir: true,
      // E2E coverage runs map Chromium V8 byte ranges back to frontend TypeScript sources.
      // Hidden sourcemaps and unminified output preserve 1:1 statement and branch line numbers
      // with Vitest without emitting sourceMappingURL comments or affecting normal builds.
      ...(e2eCoverageEnabled ? { sourcemap: 'hidden' as const, minify: false } : {}),
      // The post-build checker also enforces the gzip limit. Sharing its raw boundary keeps Vite's
      // generic chunk warning actionable instead of warning below the project's deliberate budget.
      chunkSizeWarningLimit: ENTRY_RAW_LIMIT_KB,
    },
    plugins: [
      react(),
      tailwindcss(),
      // Paraglide generates messages from committed sources in packages/i18n during dev and builds.
      // Package scripts precompile them so direct type-check, backend and Vitest commands can
      // resolve the output. The active locale stays client-only in a global variable; baseLocale
      // keeps English as the fallback without a page reload or server round-trip.
      paraglideVitePlugin({
        project: '../../packages/i18n/project.inlang',
        outdir: '../../packages/i18n/dist',
        outputStructure: 'locale-modules',
        strategy: ['globalVariable', 'baseLocale'],
        emitTsDeclarations: true,
        emitGitIgnore: false,
        emitPrettierIgnore: false,
        emitReadme: false,
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        // Point Vite dev/test directly at the live compiled Paraglide output so message edits
        // hot-reload immediately without waiting for pnpm's injected workspace copy to re-sync.
        '@capacitylens/i18n/messages': fileURLToPath(
          new URL('../../packages/i18n/dist/messages.js', import.meta.url)
        ),
        '@capacitylens/i18n/runtime': fileURLToPath(
          new URL('../../packages/i18n/dist/runtime.js', import.meta.url)
        ),
      },
    },
    // Bind IPv4 loopback so clients using 127.0.0.1 can reach the server regardless of localhost address ordering.
    // Refuse occupied ports so the launcher and browser retain the same endpoint.
    server: {
      host: '127.0.0.1',
      port: servicePort,
      strictPort: true,
      // The dev proxy and full-stack launcher share the configured port lane API port so browser requests stay same-origin.
      proxy: {
        '/api': {
          // Keep this `CAPACITYLENS_DEV_API_PORT ?? port lane dbApi` default identical to
          // scripts/dev/dev-fullstack.mjs's API_PORT so the launcher and this proxy stay in lockstep.
          target: `http://localhost:${devApiPort}`,
          changeOrigin: true,
        },
        '/health': {
          target: `http://localhost:${devApiPort}`,
          changeOrigin: true,
        },
      },
    },
    // `vite preview` defaults to 4173, so it needs a port lane too.
    preview: {
      host: '127.0.0.1',
      port: portLanePorts.preview,
      strictPort: true,
    },
    test: {
      // Without a reserved share, use the same half-core ceiling as a solo port lane claim.
      maxWorkers: testShare(),
      environment: 'jsdom',
      env: { TZ: 'UTC' },
      setupFiles: ['./src/test/setup.ts'],
      css: true,
      include: ['src/**/*.{test,spec}.{ts,tsx}', '../../packages/shared/**/*.{test,spec}.ts'],
      exclude: ['e2e/**', 'node_modules/**', 'dist/**'],
      coverage: {
        provider: 'v8',
        reporter: ['text-summary', 'html', 'lcov'],
        // Shared package coverage runs via packages/shared/vitest.config.ts because Vitest v4
        // ignores relative parent globs outside Vite's root.
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          '**/*.test.{ts,tsx}',
          // Compile-time contract checks: tsc reads them, nothing executes them.
          '**/*.typecheck.ts',
          'src/test/**',
          'src/main.tsx',
          'src/router.tsx',
          'src/vite-env.d.ts',
        ],
      },
    },
  }
})
