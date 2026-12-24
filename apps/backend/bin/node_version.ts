const supportedRange = 'Node >=24.11.1'

/** Preserve the supported native-server runtime range at every deployed entry point. */
export function isSupportedNodeVersion(version: string) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) return false
  const [major, minor, patch] = match.slice(1).map(Number)
  return major > 24 || (major === 24 && (minor > 11 || (minor === 11 && patch >= 1)))
}

/** Refuse unsupported Node before importing providers or opening application data. */
export function assertSupportedNodeVersion(version = process.versions.node) {
  if (!isSupportedNodeVersion(version)) {
    throw new Error(
      `CapacityLens requires ${supportedRange}; found Node ${version}. Use nvm use for the default Node 24 runtime.`
    )
  }
}
