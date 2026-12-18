import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { BrowserContext, Page } from '@playwright/test'
import { CoverageReport } from 'monocart-coverage-reports'
import type { V8CoverageEntry } from 'monocart-coverage-reports'
import {
  extractBuiltAssetPath,
  isE2eCoverageEnabled,
  isIncludedFrontendSource,
  normalizeFrontendSourcePath,
} from '../scripts/e2e/e2eCoveragePaths.mjs'

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url))
const DIST_DIR = resolve(REPO_ROOT, 'dist')
const COVERAGE_DIR = resolve(REPO_ROOT, 'e2e/coverage')
const RAW_COVERAGE_DIR = resolve(COVERAGE_DIR, 'raw')

type RawScriptCoverage = {
  assetPath: string
  functions: unknown[]
}

export type PageCoverageCollector = {
  trackPage: (page: Page) => Promise<void>
  collectPage: (page: Page) => Promise<void>
  collectContext: (context: BrowserContext) => Promise<void>
  flush: () => Promise<void>
}

const noopCollector: PageCoverageCollector = {
  trackPage: async () => {},
  collectPage: async () => {},
  collectContext: async () => {},
  flush: async () => {},
}

/** Clear stale raw browser coverage files before a new Playwright run starts. */
export async function clearRawE2eCoverageDir(): Promise<void> {
  if (!isE2eCoverageEnabled()) return
  await rm(RAW_COVERAGE_DIR, { recursive: true, force: true })
  await mkdir(RAW_COVERAGE_DIR, { recursive: true })
}

/**
 * Create a per-test Chromium JS coverage collector. Returns a no-op collector unless
 * `CAPACITYLENS_E2E_COVERAGE=1` and the test runs on Chromium.
 */
export function createPageCoverageCollector(
  browserName: string,
  workerIndex: number
): PageCoverageCollector {
  if (!isE2eCoverageEnabled() || browserName !== 'chromium') {
    return noopCollector
  }

  const startedPages = new Map<Page, Promise<boolean>>()
  const collected: RawScriptCoverage[] = []

  const trackPage = async (page: Page): Promise<void> => {
    const existing = startedPages.get(page)
    if (existing) {
      await existing
      return
    }
    const startPromise = (async () => {
      if (page.isClosed()) return false
      try {
        await page.coverage.startJSCoverage({ resetOnNavigation: false })
        return true
      } catch {
        return false
      }
    })()
    startedPages.set(page, startPromise)
    await startPromise
  }

  const collectPage = async (page: Page): Promise<void> => {
    const startPromise = startedPages.get(page)
    if (!startPromise) return
    startedPages.delete(page)
    const started = await startPromise
    if (!started || page.isClosed()) return
    try {
      const entries = await page.coverage.stopJSCoverage()
      for (const entry of entries) {
        const assetPath = extractBuiltAssetPath(entry.url)
        if (!assetPath) continue
        collected.push({ assetPath, functions: entry.functions })
      }
    } catch {
      // A test may close its page or context while teardown runs; skip cleanly.
    }
  }

  const collectContext = async (context: BrowserContext): Promise<void> => {
    await Promise.all(context.pages().map((page) => collectPage(page)))
  }

  const flush = async (): Promise<void> => {
    const remainingPages = [...startedPages.keys()]
    await Promise.all(remainingPages.map((page) => collectPage(page)))
    if (collected.length === 0) return
    await mkdir(RAW_COVERAGE_DIR, { recursive: true })
    const outFile = resolve(RAW_COVERAGE_DIR, `w${workerIndex}-${randomUUID()}.json`)
    await writeFile(outFile, JSON.stringify(collected), 'utf8')
    collected.length = 0
  }

  return { trackPage, collectPage, collectContext, flush }
}

type LoadedAsset = {
  url: string
  source: string
  sourceMap: unknown
}

async function loadBuiltAsset(
  assetPath: string,
  cache: Map<string, LoadedAsset | null>
): Promise<LoadedAsset | null> {
  if (cache.has(assetPath)) {
    return cache.get(assetPath) ?? null
  }
  const distFile = resolve(DIST_DIR, assetPath)
  const mapFile = `${distFile}.map`
  try {
    const [source, mapText] = await Promise.all([
      readFile(distFile, 'utf8'),
      readFile(mapFile, 'utf8'),
    ])
    const loaded: LoadedAsset = {
      url: pathToFileURL(distFile).href,
      source,
      sourceMap: JSON.parse(mapText) as unknown,
    }
    cache.set(assetPath, loaded)
    return loaded
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    console.warn(
      `e2e-coverage: unable to load built asset or sourcemap for ${assetPath}: ${reason}`
    )
    cache.set(assetPath, null)
    return null
  }
}

/**
 * Convert raw Chromium V8 coverage files collected across Playwright workers into a single
 * repository-root-relative LCOV report (`e2e/coverage/lcov.info`) using Vite's hidden sourcemaps.
 */
export async function generateE2eCoverageReport(): Promise<void> {
  if (!isE2eCoverageEnabled()) return

  let rawFiles: string[]
  try {
    rawFiles = (await readdir(RAW_COVERAGE_DIR)).filter((name) => name.endsWith('.json'))
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    console.warn(`e2e-coverage: unable to read raw coverage directory: ${reason}`)
    return
  }
  if (rawFiles.length === 0) {
    console.warn('e2e-coverage: no raw browser coverage files were collected; skipping report.')
    return
  }

  const coverageReport = new CoverageReport({
    name: 'CapacityLens Frontend E2E Coverage',
    outputDir: COVERAGE_DIR,
    baseDir: REPO_ROOT,
    clean: false,
    cleanCache: true,
    reports: [['lcovonly', { file: 'lcov.info' }], ['console-summary']],
    sourceFilter: (sourcePath: string) => isIncludedFrontendSource(sourcePath),
    sourcePath: (filePath: string) => normalizeFrontendSourcePath(filePath),
  })

  const assetCache = new Map<string, LoadedAsset | null>()
  let matchedEntries = 0
  for (const fileName of rawFiles) {
    const rawText = await readFile(resolve(RAW_COVERAGE_DIR, fileName), 'utf8')
    const rawEntries = JSON.parse(rawText) as RawScriptCoverage[]
    const entries: V8CoverageEntry[] = []
    for (const rawEntry of rawEntries) {
      const asset = await loadBuiltAsset(rawEntry.assetPath, assetCache)
      if (!asset) continue
      entries.push({
        url: asset.url,
        source: asset.source,
        sourceMap: asset.sourceMap,
        functions: rawEntry.functions,
      })
    }
    if (entries.length > 0) {
      matchedEntries += entries.length
      await coverageReport.add(entries)
    }
  }

  if (matchedEntries === 0) {
    console.warn(
      'e2e-coverage: no collected scripts matched built assets with sourcemaps in dist/; skipping report.'
    )
    await rm(RAW_COVERAGE_DIR, { recursive: true, force: true })
    return
  }

  await coverageReport.generate()
  await rm(RAW_COVERAGE_DIR, { recursive: true, force: true })
}
