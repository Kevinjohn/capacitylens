// Uploads the built Linux archives to the GitHub release of a tag:
//
//   RELEASE_TAG=v1.2.3 GH_REPO=owner/repo node scripts/release/publish-release-archives.mjs <dir>
//
// Nothing is uploaded unless both archives match their checksums and were built from the commit
// the tag names. A file that is already published stays as it is: the same bytes are skipped and
// different bytes stop the run, so a download an operator has verified never changes.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ARCHITECTURES = ['arm64', 'x64']
const CHECKSUMS = 'SHA256SUMS.txt'

const sha256 = async (path) =>
  createHash('sha256')
    .update(await readFile(path))
    .digest('hex')

/**
 * Verify both archives in `directory` and write their combined checksum list. Returns the SHA-256
 * of every file to publish, by file name.
 */
export async function verifyReleaseArchives({ directory, tag, commit }) {
  const version = tag.replace(/^v/, '')
  const digests = {}
  for (const arch of ARCHITECTURES) {
    const name = `capacitylens-${version}-linux-${arch}.tar.gz`
    const archive = join(directory, name)
    digests[name] = await sha256(archive)
    if ((await readFile(`${archive}.sha256`, 'utf8')) !== `${digests[name]}  ${name}\n`)
      throw new Error(`${name} does not match its checksum.`)
    const metadata = JSON.parse(
      execFileSync('tar', ['-xzOf', archive, './RELEASE.json'], { encoding: 'utf8' })
    )
    const expected = { version, platform: 'linux', arch, commit }
    for (const [field, value] of Object.entries(expected)) {
      if (metadata[field] !== value)
        throw new Error(`${name} has ${field} ${metadata[field]}, not ${value}.`)
    }
  }
  const list = Object.entries(digests).map(([name, digest]) => `${digest}  ${name}\n`)
  await writeFile(join(directory, CHECKSUMS), list.join(''))
  return { ...digests, [CHECKSUMS]: await sha256(join(directory, CHECKSUMS)) }
}

/**
 * The names of the files still to upload. `published` is the release's assets as GitHub lists
 * them; one of our names with any digest but ours is an error.
 */
export function selectUploads(digests, published) {
  return Object.keys(digests).filter((name) => {
    const asset = published.find((candidate) => candidate.name === name)
    if (!asset) return true
    if (asset.digest !== `sha256:${digests[name]}`)
      throw new Error(
        `${name} is already published with different contents and was left unchanged.`
      )
    return false
  })
}

function gh(...args) {
  return execFileSync('gh', args, { encoding: 'utf8' }).trim()
}

async function main(directory) {
  const tag = process.env.RELEASE_TAG
  const repo = process.env.GH_REPO
  if (!directory || !tag || !repo) {
    console.error('An archive directory, RELEASE_TAG and GH_REPO are required.')
    process.exit(2)
  }
  if (!/^v\d/.test(tag)) throw new Error(`${tag} is not a release tag.`)
  const ref = `repos/${repo}/commits/${encodeURIComponent(`refs/tags/${tag}`)}`
  const commit = gh('api', ref, '--jq', '.sha')
  const digests = await verifyReleaseArchives({ directory, tag, commit })

  const releases = JSON.parse(
    gh('release', 'list', '--repo', repo, '--limit', '1000', '--json', 'tagName')
  )
  if (!releases.some((release) => release.tagName === tag))
    gh('release', 'create', tag, '--repo', repo, '--generate-notes', '--title', tag)
  const readAssets = () =>
    JSON.parse(gh('release', 'view', tag, '--repo', repo, '--json', 'assets')).assets
  const uploads = selectUploads(digests, readAssets())
  if (uploads.length > 0) {
    const paths = uploads.map((name) => join(directory, name))
    gh('release', 'upload', tag, '--repo', repo, ...paths)
  }
  // Read the release back, so the checksums below describe what GitHub serves.
  const missing = selectUploads(digests, readAssets())
  if (missing.length > 0) throw new Error(`The release is missing ${missing.join(', ')}.`)
  for (const [name, digest] of Object.entries(digests))
    console.log(`${uploads.includes(name) ? 'uploaded' : 'unchanged'}  ${digest}  ${name}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await main(process.argv[2])
