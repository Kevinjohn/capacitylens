import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareContainerRuntime } from './docker/prepare-container-runtime.mjs'

const RELEASE_PACKAGING_FILES = [
  'packaging/release/capacitylens.service',
  'packaging/release/capacitylens.env.example',
  'packaging/release/capacitylens.nginx.conf',
  'packaging/release/Caddyfile.example',
]

/** The version a smoke build carries; it names no release, so the manifests are not compared. */
const SMOKE_VERSION = 'v0.0.0-smoke'

const RELEASE_MANIFESTS = [
  'package.json',
  'apps/backend/package.json',
  'apps/frontend/package.json',
  'packages/i18n/package.json',
  'packages/shared/package.json',
]

/**
 * The commit the checkout is at, after proving that the built web app carries it and that every
 * manifest names the release. The checkout decides: a manual run's `GITHUB_SHA` names the branch it
 * was started from, which need not be the selected tag's commit.
 */
export async function resolveReleaseCommit(repositoryRoot, version) {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  }).trim()
  if (version !== SMOKE_VERSION) {
    for (const manifest of RELEASE_MANIFESTS) {
      const found = JSON.parse(await readFile(join(repositoryRoot, manifest), 'utf8')).version
      if (found !== version.replace(/^v/, ''))
        throw new Error(`${manifest} is version ${found}, not ${version}.`)
    }
  }
  const assets = join(repositoryRoot, 'apps/backend/build/public/assets')
  for (const name of await readdir(assets)) {
    if (name.endsWith('.js') && (await readFile(join(assets, name), 'utf8')).includes(commit))
      return commit
  }
  throw new Error(`The built web app does not carry commit ${commit}.`)
}

/** Build the canonical filename for a native Linux release archive. */
export function releaseArchiveName(version, arch) {
  const normalizedVersion = version.replace(/^v/, '')
  return `capacitylens-${normalizedVersion}-linux-${arch}.tar.gz`
}

/**
 * Assemble a self-contained native Linux release tarball from a built checkout and disposable
 * production `pnpm deploy` directory. The extracted layout matches `/opt/capacitylens` expected by
 * `packaging/release/capacitylens.service` and `packaging/release/capacitylens.nginx.conf`.
 */
export async function buildReleaseArchive({
  repositoryRoot,
  deployment,
  outputDir,
  version,
  arch = process.arch,
  commit = '',
}) {
  const archiveFileName = releaseArchiveName(version, arch)
  const archivePath = join(outputDir, archiveFileName)
  const staging = await mkdtemp(join(tmpdir(), 'capacitylens-release-archive-'))

  try {
    const backendDest = join(staging, 'apps/backend/build')
    await mkdir(join(staging, 'apps/backend'), { recursive: true })
    await prepareContainerRuntime(repositoryRoot, deployment, backendDest)

    for (const relativeFile of RELEASE_PACKAGING_FILES) {
      const source = join(repositoryRoot, relativeFile)
      const destination = join(staging, relativeFile)
      await mkdir(resolve(destination, '..'), { recursive: true })
      await cp(source, destination)
    }

    await cp(join(repositoryRoot, 'LICENSE.md'), join(staging, 'LICENSE.md'))
    await writeFile(
      join(staging, 'RELEASE.json'),
      `${JSON.stringify(
        {
          version: version.replace(/^v/, ''),
          platform: 'linux',
          arch,
          nodeVersion: process.versions.node,
          ...(commit ? { commit } : {}),
        },
        null,
        2
      )}\n`
    )

    await mkdir(outputDir, { recursive: true })
    // Root extracts the archive and the service user reads it: a temporary directory is private to
    // its creator, and the build user's numeric ID may belong to someone else on the host.
    await chmod(staging, 0o755)
    const rootOwned = ['--owner=0', '--group=0', '--numeric-owner']
    execFileSync('tar', [...rootOwned, '-czf', archivePath, '-C', staging, '.'], {
      stdio: 'inherit',
    })

    const digest = createHash('sha256')
      .update(await readFile(archivePath))
      .digest('hex')
    const checksumLine = `${digest}  ${basename(archivePath)}\n`
    const checksumPath = `${archivePath}.sha256`
    await writeFile(checksumPath, checksumLine)

    return { archivePath, checksumPath, sha256: digest }
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [repositoryRoot, deployment, outputDir, version, arch] = process.argv.slice(2)
  if (!repositoryRoot || !deployment || !outputDir || !version) {
    console.error(
      'Usage: node scripts/release/build-release-archive.mjs <repoRoot> <deployDir> <outputDir> <version> [arch]'
    )
    process.exit(2)
  }
  const result = await buildReleaseArchive({
    repositoryRoot: resolve(repositoryRoot),
    deployment: resolve(deployment),
    outputDir: resolve(outputDir),
    version,
    arch: arch || process.arch,
    commit: await resolveReleaseCommit(resolve(repositoryRoot), version),
  })
  console.log(`Built ${result.archivePath} (${result.sha256})`)
}
