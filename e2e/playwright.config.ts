import { defineConfig, devices } from '@playwright/test'
import type { ReporterDescription } from '@playwright/test'
import { parseReportPhaseName } from '../scripts/e2e/playwrightServerScope'
import { resolvePlaywrightRunMode } from '../scripts/e2e/playwrightRunMode.mjs'
import { configurationWorkerCount } from '../scripts/e2e/playwrightWorkers.mjs'

const runMode = resolvePlaywrightRunMode(process.env)
const projectEnabled = (name: (typeof runMode.projects)[number]) => runMode.projects.includes(name)
const reportPhase = parseReportPhaseName(process.env.CAPACITYLENS_E2E_PHASE)
const reporters: ReporterDescription[] = process.env.CI
  ? [
      ['github'],
      ['html', { outputFolder: `../playwright-report/${reportPhase}`, open: 'never' }],
      ['junit', { outputFile: `../test-results/${reportPhase}.xml` }],
    ]
  : [['list']]
const specExtension = String.raw`(?:ts|tsx|mts|cts)`
const anySpec = new RegExp(String.raw`\.spec\.${specExtension}$`, 'i')
// WebKit and Firefox run only the tests whose result can differ between engines; Chromium runs all.
const engineSensitive = /@engine/

/** Every Playwright worker owns one real SQLite-backed server serving the built SPA. */
export default defineConfig({
  testDir: '.',
  globalSetup: './globalSetup.ts',
  globalTeardown: './globalTeardown.ts',
  fullyParallel: true,
  forbidOnly: true,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  workers: configurationWorkerCount(),
  retries: process.env.CI ? 2 : 0,
  reporter: reporters,
  outputDir: `../test-results/artifacts/${reportPhase}`,
  use: { trace: 'on-first-retry' },
  projects: [
    ...(projectEnabled('chromium')
      ? [
          {
            name: 'chromium',
            testMatch: anySpec,
            use: { ...devices['Desktop Chrome'] },
          },
        ]
      : []),
    ...(projectEnabled('webkit')
      ? [
          {
            name: 'webkit',
            testMatch: anySpec,
            grep: engineSensitive,
            use: { ...devices['Desktop Safari'] },
          },
        ]
      : []),
    ...(projectEnabled('firefox')
      ? [
          {
            name: 'firefox',
            testMatch: anySpec,
            grep: engineSensitive,
            use: { ...devices['Desktop Firefox'] },
          },
        ]
      : []),
  ],
})
