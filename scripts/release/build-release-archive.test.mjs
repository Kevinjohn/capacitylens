import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { buildReleaseArchive, releaseArchiveName } from './build-release-archive.mjs'

test('releaseArchiveName normalizes tag prefixes and architecture names', () => {
  assert.equal(
    releaseArchiveName('v0.104.0-beta', 'x64'),
    'capacitylens-v0.104.0-beta-linux-x64.tar.gz'
  )
  assert.equal(releaseArchiveName('1.0.0', 'arm64'), 'capacitylens-v1.0.0-linux-arm64.tar.gz')
})

test('buildReleaseArchive creates a verified, self-contained runtime tarball', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'capacitylens-tarball-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))

  const repo = join(root, 'repo')
  const deployment = join(root, 'deployment')
  const outputDir = join(root, 'out')
  const extracted = join(root, 'extracted')

  await mkdir(join(repo, 'apps/backend/build/bin'), { recursive: true })
  await mkdir(join(repo, 'apps/backend/build/public'), { recursive: true })
  await mkdir(join(repo, 'apps/backend/build/tests'), { recursive: true })
  await mkdir(join(repo, 'packaging/release'), { recursive: true })
  await mkdir(join(deployment, 'node_modules/@capacitylens'), { recursive: true })

  await writeFile(join(repo, 'pnpm-workspace.yaml'), 'allowBuilds:\n  better-sqlite3: true\n')
  await writeFile(join(repo, 'LICENSE.md'), 'GPL-3.0-or-later\n')
  await writeFile(join(repo, 'apps/backend/build/bin/server.js'), 'export {}\n')
  await writeFile(join(repo, 'apps/backend/build/bin/test.js'), 'export {}\n')
  await writeFile(join(repo, 'apps/backend/build/bin/server.js.map'), '{}\n')
  await writeFile(join(repo, 'apps/backend/build/public/index.html'), '<!doctype html>\n')
  for (const name of [
    'capacitylens.service',
    'capacitylens.env.example',
    'capacitylens.nginx.conf',
    'Caddyfile.example',
  ]) {
    await writeFile(join(repo, 'packaging/release', name), `# ${name}\n`)
  }
  await symlink('/not-a-runtime', join(deployment, 'node_modules/@capacitylens/backend'))

  const result = await buildReleaseArchive({
    repositoryRoot: repo,
    deployment,
    outputDir,
    version: 'v0.104.0-beta',
    arch: 'x64',
    commit: 'deadbeef',
  })

  const actualSha = createHash('sha256')
    .update(await readFile(result.archivePath))
    .digest('hex')
  assert.equal(result.sha256, actualSha)
  assert.equal(
    await readFile(result.checksumPath, 'utf8'),
    `${actualSha}  capacitylens-v0.104.0-beta-linux-x64.tar.gz\n`
  )

  await mkdir(extracted, { recursive: true })
  execFileSync('tar', ['-xzf', result.archivePath, '-C', extracted])

  assert.equal(
    await readFile(join(extracted, 'apps/backend/build/bin/server.js'), 'utf8'),
    'export {}\n'
  )
  assert.equal(
    await readFile(join(extracted, 'apps/backend/build/public/index.html'), 'utf8'),
    '<!doctype html>\n'
  )
  assert.equal(
    await readFile(join(extracted, 'packaging/release/capacitylens.service'), 'utf8'),
    '# capacitylens.service\n'
  )
  const releaseMetadata = JSON.parse(await readFile(join(extracted, 'RELEASE.json'), 'utf8'))
  assert.equal(releaseMetadata.version, '0.104.0-beta')
  assert.equal(releaseMetadata.platform, 'linux')
  assert.equal(releaseMetadata.arch, 'x64')
  assert.equal(releaseMetadata.commit, 'deadbeef')

  for (const excluded of [
    'apps/backend/build/tests',
    'apps/backend/build/bin/test.js',
    'apps/backend/build/bin/server.js.map',
  ]) {
    await assert.rejects(readFile(join(extracted, excluded)), { code: 'ENOENT' })
  }
})
