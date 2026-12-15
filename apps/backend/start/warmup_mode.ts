let warmupMode = false

/** Marks the current process as booting in AdonisJS warmup mode (e.g. `node ace codegen`). */
export function enableWarmupMode() {
  warmupMode = true
}

/** Whether the application is booting solely for router warmup / static codegen. */
export function isWarmupMode() {
  return warmupMode
}
