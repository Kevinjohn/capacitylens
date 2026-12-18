import { generateE2eCoverageReport } from './e2eCoverage'

/** Finalize browser V8 coverage into `e2e/coverage/lcov.info` when coverage collection is enabled. */
export default async function globalTeardown(): Promise<void> {
  await generateE2eCoverageReport()
}
