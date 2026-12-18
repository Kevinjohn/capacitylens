const FRONTEND_SOURCE_PREFIX = 'apps/frontend/src/'

const EXCLUDED_FRONTEND_EXACT = new Set([
  'apps/frontend/src/main.tsx',
  'apps/frontend/src/router.tsx',
  'apps/frontend/src/vite-env.d.ts',
])

/** Return true when browser V8 coverage collection is enabled for this run. */
export function isE2eCoverageEnabled(environment = process.env) {
  return environment.CAPACITYLENS_E2E_COVERAGE === '1'
}

/**
 * Extract the `/assets/*.js` relative path (e.g. `assets/index-abc.js`) from a browser script URL,
 * or return null for non-application scripts (inline scripts, extensions, non-JS assets).
 */
export function extractBuiltAssetPath(url) {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    const pathname = parsed.pathname.replace(/^\/+/, '')
    if (!pathname.startsWith('assets/') || !pathname.endsWith('.js')) return null
    if (pathname.includes('..')) return null
    // Rolldown's synthetic runtime chunk contains no application code and emits no sourcemap.
    if (/^assets\/rolldown-runtime-[^/]+\.js$/.test(pathname)) return null
    return pathname
  } catch {
    return null
  }
}

/**
 * Normalize a sourcemap path (relative to `dist/assets/` or repository root) into a clean
 * POSIX repository-root-relative path when it points inside `apps/frontend/src/`.
 */
export function normalizeFrontendSourcePath(filePath) {
  const posix = filePath.replaceAll('\\', '/')
  const markerIndex = posix.indexOf(FRONTEND_SOURCE_PREFIX)
  if (markerIndex !== -1) {
    return posix.slice(markerIndex)
  }
  return posix.replace(/^(?:\.\.\/)+/, '').replace(/^\.\//, '')
}

/**
 * Keep only authored frontend application files matching `apps/frontend/vite.config.ts` coverage
 * rules. Compiled workspace bundles (`packages/shared/dist/**`), generated Paraglide files,
 * tests and node_modules are excluded.
 */
export function isIncludedFrontendSource(filePath) {
  const normalized = normalizeFrontendSourcePath(filePath)
  if (!normalized.startsWith(FRONTEND_SOURCE_PREFIX)) return false
  if (normalized.includes('/node_modules/')) return false
  if (EXCLUDED_FRONTEND_EXACT.has(normalized)) return false
  if (normalized.startsWith('apps/frontend/src/paraglide/')) return false
  if (normalized.startsWith('apps/frontend/src/test/')) return false
  if (/\.test\.(?:ts|tsx)$/.test(normalized)) return false
  if (normalized.endsWith('.typecheck.ts')) return false
  return /\.(?:ts|tsx)$/.test(normalized)
}
