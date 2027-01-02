import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { selectUploads, verifyReleaseArchives } from './publish-release-archives.mjs'

const tag = 'v1.2.3'
const commit = 'a'.repeat(40)
const x64 = 'capacitylens-1.2.3-linux-x64.tar.gz'
const arm64 = 'capacitylens-1.2.3-linux-arm64.tar.gz'

async function archives(t, overrides = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'capacitylens-publish-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  for (const [arch, name] of Object.entries({ x64, arm64 })) {
    const source = join(directory, arch)
    await mkdir(source)
    const metadata = { version: '1.2.3', platform: 'linux', arch, commit, ...overrides[arch] }
    await writeFile(join(source, 'RELEASE.json'), JSON.stringify(metadata))
    execFileSync('tar', ['-czf', join(directory, name), '-C', source, '.'])
    const digest = createHash('sha256')
      .update(await readFile(join(directory, name)))
      .digest('hex')
    await writeFile(join(directory, `${name}.sha256`), `${digest}  ${name}\n`)
  }
  return directory
}

test(
  'both archives of the tagged commit pass and share one checksum list',
  { skip: process.platform !== 'linux' && 'Release archives are built with GNU tar on Linux.' },
  async (t) => {
    const directory = await archives(t)
    const digests = await verifyReleaseArchives({ directory, tag, commit })
    assert.deepEqual(Object.keys(digests), [arm64, x64, 'SHA256SUMS.txt'])
    execFileSync('sha256sum', ['--check', '--strict', 'SHA256SUMS.txt'], { cwd: directory })
  }
)

test('another commit, version or architecture, a bad checksum or a missing archive stops', async (t) => {
  const verify = async (directory) => verifyReleaseArchives({ directory, tag, commit })
  for (const [override, message] of [
    [{ commit: 'b'.repeat(40) }, /has commit b+, not a+/],
    [{ commit: undefined }, /has commit undefined/],
    [{ version: '0.0.0-smoke' }, /has version 0.0.0-smoke, not 1.2.3/],
    [{ arch: 'arm64' }, /has arch arm64, not x64/],
  ])
    await assert.rejects(verify(await archives(t, { x64: override })), message)

  const altered = await archives(t)
  await appendFile(join(altered, x64), 'changed')
  await assert.rejects(verify(altered), /x64.tar.gz does not match its checksum/)

  const incomplete = await archives(t)
  await rm(join(incomplete, x64))
  await assert.rejects(verify(incomplete), { code: 'ENOENT' })
})

test('published files are kept: identical bytes are skipped and different bytes stop', () => {
  const digests = { [arm64]: '1'.repeat(64), [x64]: '2'.repeat(64) }
  const published = (name, digest) => ({ name, digest })
  assert.deepEqual(selectUploads(digests, []), [arm64, x64])
  assert.deepEqual(selectUploads(digests, [published(arm64, `sha256:${'1'.repeat(64)}`)]), [x64])
  for (const digest of [`sha256:${'3'.repeat(64)}`, null])
    assert.throws(
      () => selectUploads(digests, [published(x64, digest)]),
      /already published with different contents/
    )
})
