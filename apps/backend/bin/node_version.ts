const supportedRange = 'Node >=24.0.0'

/** Preserve the supported native-server runtime range at every deployed entry point. */
export function isSupportedNodeVersion(version: string) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!match) return false
  const major = Number(match[1])
  return major >= 24
}

/** Refuse unsupported Node before importing providers or opening application data. */
export function assertSupportedNodeVersion(version = process.versions.node) {
  if (!isSupportedNodeVersion(version)) {
    throw new Error(
      `CapacityLens requires ${supportedRange}; found Node ${version}. Use nvm use for the default Node 24 runtime.`
    )
  }
}
