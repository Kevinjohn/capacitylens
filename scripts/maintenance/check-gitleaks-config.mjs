// Validates .gitleaks.toml, the secret scanner's reviewed fixture allowlist.
//
// Guard against allowlist mistakes that make the secret scan report fewer findings.
//
// Gitleaks skips matching files before scanning them, so a `paths` allowlist can hide secrets in
// every matched file rather than narrowing a value pattern.
//
// Gitleaks 8.24 reads [allowlist]; an unsupported [[allowlists]] table would be visible to this checker but ignored by the scanner.
//
// Fixture patterns must match whole hyphen-separated segments so ordinary values such as latest-secret remain reportable.
//
// Scope: this checks the allowlist's shape and its patterns' classification behaviour. It does not
// run gitleaks because the gate job has no gitleaks binary, so it cannot prove the scanner loads this
// file. The security workflow proves that, by passing with no .gitleaksignore present to fall back
// on. Note also that gitleaks compiles these patterns with Go's RE2 while this check uses
// JavaScript's engine; the patterns here are plain character classes and alternations, which both
// engines read identically, but anything exotic added later would need a real gitleaks run.

import { readFileSync } from 'node:fs'

const configPath = '.gitleaks.toml'
const raw = readFileSync(configPath, 'utf8')
const failures = []

// Exact development fixtures include test app keys, the scaffold example, idempotency keys,
// fictional test-account passwords and the e2e drain proxy's header name.
const developmentValues = [
  'capacitylens-test-key-0123456789abcdef',
  'capacitylens-e2e-key-0123456789abcdef',
  'zKXHe-Ahdb7aPK1ylAJlRgTefktEaACi',
  'ownership-broken-owner-key-0001',
  'ownership-notify-key-0001',
  'nightwing-secret-2026',
  'kal-el-fortress-2026',
  'lasso-of-truth-2026',
  'x-capacitylens-e2e-test',
]

// Reviewed development values must remain allowlisted so full-history scans stay actionable.
const fixtures = [
  'idempotency-1',
  'idempotency-2',
  'wrong-idempotency-1',
  'valid-idempotency-key-0001',
  'correlation-test-secret-0123456789abcdef',
  'crash-fixture-secret-0123456789abcdef',
  'fixture-secret-0123456789abcdef-012345',
  'capacitylens-oidc-e2e-secret-0123456789abcdef',
  'capacitylens-auth-e2e-secret-0123456789abcdef',
  'auth-e2e-bootstrap-token-0123456789abcdef',
  'unique-passphrase-2026',
  '0123456789abcdef0123456789abcdef',
  ...developmentValues,
]

// Assemble high-entropy credentials from short fragments so scanner test values exist only in
// memory and do not trigger the scan against this source file.
const joinCredentialFragments = (...fragments) => fragments.join('')
const randomLooking = joinCredentialFragments('Xk92mQpL', 'zR7vT4nB', '8wYcJ3fH', '6sD1gA5e')
const alsoRandomLooking = joinCredentialFragments('Zq4vN8xR', '2mK7pL5t', 'W9yB3cF6', 'hJ1sD0gA')

// Values that must stay reportable: an ordinary high-entropy credential, then near-misses of the
// fixture patterns that exist to catch a pattern loosened past its intent.
const credentials = [
  randomLooking,
  // "latest" ends in "test": a pattern anchored on characters rather than segments allowlists this.
  'latest-secret-0123456789abcdef',
  // A fixture prefix does not make the rest of a value fake.
  `fixture-secret-${alsoRandomLooking}`,
  // Trailing material past the counter means this is not the counter-style key it imitates.
  `idempotency-1-${randomLooking}`,
  // Keep this exception exact and anchored so near-matching credentials remain reportable.
  'prefix-unique-passphrase-2026',
  'unique-passphrase-2026-suffix',
  'prefix-0123456789abcdef0123456789abcdef',
  '0123456789abcdef0123456789abcdef-suffix',
  '0123456789abcdef0123456789abcdee',
  ...developmentValues.flatMap((value) => [
    `prefix-${value}`,
    `${value}-suffix`,
    `${value.slice(0, -1)}X`,
  ]),
  `capacitylens-test-key-${randomLooking}`,
  `capacitylens-e2e-key-${randomLooking}`,
  'capacitylens-prod-key-0123456789abcdef',
]

// Track the current TOML table so `paths` is judged only where it would do harm.
let inAllowlist = false
let globalAllowlistCount = 0
for (const line of raw.split('\n')) {
  const text = line.includes("'''") ? line : line.replace(/#.*$/, '')
  const header = text.match(/^\s*\[{1,2}([^\]]+)\]{1,2}\s*$/)
  if (header) {
    const table = header[1].trim()
    if (table === 'allowlists') {
      failures.push(
        '`[[allowlists]]` is not a supported global Gitleaks 8.24 table; use the singular `[allowlist]` table.'
      )
    }
    inAllowlist = table === 'allowlist'
    if (inAllowlist) globalAllowlistCount += 1
    continue
  }
  if (inAllowlist && /^\s*paths\s*=/.test(text)) {
    failures.push(
      '`paths` is set inside an [[allowlists]] block. Gitleaks skips matching files before ' +
        'scanning them, so this stops reporting every secret in those files, not just the ' +
        'allowlisted values. Scope by value pattern instead.'
    )
  }
}

if (globalAllowlistCount !== 1) {
  failures.push(`Expected exactly one global [allowlist] table, found ${globalAllowlistCount}.`)
}

if (!/^\s*useDefault\s*=\s*true\s*$/m.test(raw)) {
  failures.push('[extend] useDefault must be true; without it the default rule set is discarded.')
}

// Patterns are written as TOML literal strings so backslashes survive; collect them in order.
const patterns = [...raw.matchAll(/'''([\s\S]*?)'''/g)].map((match) => match[1])
if (patterns.length === 0) {
  failures.push('No allowlist patterns found — the config parses but allowlists nothing.')
}

const compiled = []
for (const pattern of patterns) {
  try {
    compiled.push(new RegExp(pattern))
  } catch (cause) {
    // Collect invalid regex diagnostics so the configuration check reports every failure before exiting.
    failures.push(`Pattern does not compile: ${pattern} (${cause.message})`)
  }
}

if (compiled.length === patterns.length) {
  for (const value of fixtures) {
    if (!compiled.some((expression) => expression.test(value))) {
      failures.push(
        `Reviewed fixture value is no longer allowlisted, so the scan will fail on it: ${value}`
      )
    }
  }
  for (const value of credentials) {
    const matched = compiled.find((expression) => expression.test(value))
    if (matched) {
      failures.push(
        `A credential-shaped value is allowlisted by ${matched.source} and would go unreported: ${value}`
      )
    }
  }
}

if (failures.length > 0) {
  console.error(`${configPath} is unsafe:\n  ${failures.join('\n  ')}`)
  process.exit(1)
}

console.log(
  `Gitleaks allowlist: ${patterns.length} patterns cover ${fixtures.length} reviewed fixtures and ` +
    `leave ${credentials.length} credential-shaped values reportable.`
)
