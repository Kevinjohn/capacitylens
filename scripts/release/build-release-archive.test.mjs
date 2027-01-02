import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  buildReleaseArchive,
  releaseArchiveName,
  resolveReleaseCommit,
} from './build-release-archive.mjs'

test('releaseArchiveName normalizes tag prefixes and architecture names', () => {
  assert.equal(
    releaseArchiveName('v0.104.0-beta', 'x64'),
    'capacitylens-0.104.0-beta-linux-x64.tar.gz'
  )
  assert.equal(releaseArchiveName('1.0.0', 'arm64'), 'capacitylens-1.0.0-linux-arm64.tar.gz')
})

test(
  'buildReleaseArchive creates a verified, self-contained runtime tarball',
  { skip: process.platform !== 'linux' && 'Release archives are built with GNU tar on Linux.' },
  async (t) => {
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
      `${actualSha}  capacitylens-0.104.0-beta-linux-x64.tar.gz\n`
    )

    // Extracted by root, every entry belongs to root and the service user can open the directory.
    const entries = execFileSync('tar', ['-tvzf', result.archivePath, '--numeric-owner'], {
      encoding: 'utf8',
    })
    assert.match(entries, /^drwxr-xr-x 0\/0 .* \.\/$/m)
    assert.doesNotMatch(entries, /^\S+ (?!0\/0 )/m)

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
  }
)

test('a release is stamped with the checked-out commit, and a mismatch stops the build', async (t) => {
  const repo = await mkdtemp(join(tmpdir(), 'capacitylens-release-identity-'))
  t.after(() => rm(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
  const manifests = ['.', 'apps/backend', 'apps/frontend', 'packages/i18n', 'packages/shared']
  const assets = join(repo, 'apps/backend/build/public/assets')
  await mkdir(assets, { recursive: true })
  for (const directory of manifests) {
    await mkdir(join(repo, directory), { recursive: true })
    await writeFile(join(repo, directory, 'package.json'), '{"version":"1.2.3"}\n')
  }
  git('init', '--quiet')
  git('add', '.')
  const identity = ['-c', 'user.name=Release test', '-c', 'user.email=release@example.test']
  git(...identity, 'commit', '--quiet', '--message', 'Release 1.2.3')
  const commit = git('rev-parse', 'HEAD')

  // A manual run started from another branch reports that branch's commit here.
  const dispatched = 'd'.repeat(40)
  const previous = process.env.GITHUB_SHA
  process.env.GITHUB_SHA = dispatched
  t.after(() => {
    if (previous === undefined) delete process.env.GITHUB_SHA
    else process.env.GITHUB_SHA = previous
  })
  await writeFile(join(assets, 'index.js'), `const revision = '${dispatched}'\n`)
  await assert.rejects(resolveReleaseCommit(repo, 'v1.2.3'), /does not carry commit/)
  await writeFile(join(assets, 'index.js'), `const revision = '${commit}'\n`)
  assert.equal(await resolveReleaseCommit(repo, 'v1.2.3'), commit)

  await assert.rejects(
    resolveReleaseCommit(repo, 'v1.2.4'),
    /package.json is version 1.2.3, not v1.2.4/
  )
  assert.equal(await resolveReleaseCommit(repo, 'v0.0.0-smoke'), commit)
})
