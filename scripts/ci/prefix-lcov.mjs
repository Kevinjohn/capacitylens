// Prefix relative `SF:` source paths in an LCOV report so Codecov receives exact
// repository-root-relative paths from every workspace package:
//
//   node scripts/ci/prefix-lcov.mjs <lcov-file> <prefix>
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Rewrite relative `SF:` records in an LCOV report to start with `prefix`.
 * Records that already begin with `prefix` or an absolute path are left unchanged.
 */
export function prefixLcovContent(content, prefix) {
  const normalizedPrefix = prefix.replaceAll('\\', '/').replace(/\/+$/, '') + '/'
  return content.replace(/^SF:(.+)$/gm, (line, rawPath) => {
    const normalizedPath = rawPath.replaceAll('\\', '/').replace(/^\.\//, '')
    if (
      normalizedPath.startsWith('/') ||
      /^[A-Za-z]:\//.test(normalizedPath) ||
      normalizedPath.startsWith(normalizedPrefix)
    ) {
      return `SF:${normalizedPath}`
    }
    return `SF:${normalizedPrefix}${normalizedPath}`
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [filePath, prefix] = process.argv.slice(2)
  if (!filePath || !prefix) {
    console.error('Usage: node scripts/ci/prefix-lcov.mjs <lcov-file> <prefix>')
    process.exit(1)
  }
  const original = readFileSync(filePath, 'utf8')
  const updated = prefixLcovContent(original, prefix)
  writeFileSync(filePath, updated, 'utf8')
}
