import { test } from '@japa/runner'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Dependency canary for the paired `test-exclude>glob` + `test-exclude>minimatch` overrides in
// `pnpm-workspace.yaml` (#2795): it imports nothing from the product and proves only that `c8`'s
// `test-exclude` still filters and globs cleanly under `glob@15` + `minimatch@11`. Delete this
// file together with those overrides once `test-exclude` adopts `glob@15` + `minimatch@11`.

interface TestExcludeInstance {
  shouldInstrument(filename: string, relFile?: string): boolean
  globSync(cwd?: string): string[]
  glob(cwd?: string): Promise<string[]>
}

type TestExcludeConstructor = new (options?: {
  cwd?: string
  include?: string[]
  exclude?: string[]
  extension?: string[]
}) => TestExcludeInstance

const backendRequire = createRequire(import.meta.url)
const c8Require = createRequire(backendRequire.resolve('c8'))
const TestExclude = c8Require('test-exclude') as TestExcludeConstructor

test('test-exclude filters and globs files cleanly under glob 15 and minimatch 11', async ({
  assert,
}) => {
  const directory = await mkdtemp(join(tmpdir(), 'capacitylens-test-exclude-'))
  try {
    await mkdir(join(directory, 'app', 'services'), { recursive: true })
    await mkdir(join(directory, 'node_modules', 'pkg'), { recursive: true })
    await mkdir(join(directory, 'other'), { recursive: true })

    const includedFile = join(directory, 'app', 'services', 'sample.ts')
    const excludedTypecheckFile = join(directory, 'app', 'services', 'sample.typecheck.ts')
    const excludedNodeModulesFile = join(directory, 'node_modules', 'pkg', 'index.ts')
    const outsideIncludeFile = join(directory, 'other', 'ignored.ts')

    await Promise.all([
      writeFile(includedFile, 'export const sample = 1\n'),
      writeFile(excludedTypecheckFile, 'export type Sample = number\n'),
      writeFile(excludedNodeModulesFile, 'export const vendor = 1\n'),
      writeFile(outsideIncludeFile, 'export const ignored = 1\n'),
    ])

    const exclude = new TestExclude({
      cwd: directory,
      include: ['app/**'],
      exclude: ['**/*.typecheck.ts'],
      extension: ['.ts'],
    })

    assert.isTrue(exclude.shouldInstrument(includedFile))
    assert.isFalse(exclude.shouldInstrument(excludedTypecheckFile))
    assert.isFalse(exclude.shouldInstrument(excludedNodeModulesFile))
    assert.isFalse(exclude.shouldInstrument(outsideIncludeFile))
    assert.deepEqual(exclude.globSync(directory), ['app/services/sample.ts'])
    assert.deepEqual(await exclude.glob(directory), ['app/services/sample.ts'])
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
