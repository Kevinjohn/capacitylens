import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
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

/** Build the canonical filename for a native Linux release archive. */
export function releaseArchiveName(version, arch) {
  const normalizedVersion = version.replace(/^v/, '')
  return `capacitylens-v${normalizedVersion}-linux-${arch}.tar.gz`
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
    execFileSync('tar', ['-czf', archivePath, '-C', staging, '.'], { stdio: 'inherit' })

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
    commit: process.env.GITHUB_SHA ?? '',
  })
  console.log(`Built ${result.archivePath} (${result.sha256})`)
}
