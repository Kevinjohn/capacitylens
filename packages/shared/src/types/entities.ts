// Public entry for the core domain types, table keys and entity helpers.
export * from './entityTypes.js'

export {
  APP_DATA_KEYS,
  SCOPED_KEYS,
  APP_DATA_WRITE_ORDER,
  SCOPED_WRITE_ORDER,
  FULL_DAY_HOURS,
  MAX_HOURS_PER_DAY,
} from './entityKeys.js'
export type { AppDataKey, ScopedEntityKey } from './entityKeys.js'

export {
  hasHourlyLoad,
  isScopedEntityKey,
  isSupportedLanguage,
  buildScopedTables,
  clampHoursPerDay,
  clampWorkingHoursPerDay,
  isExternalResource,
  isCapacityTracked,
  hasPersonalWorkingPattern,
  isPlaceholderResource,
  buildExternalCapacityDefaults,
  buildPlaceholderCapacityDefaults,
  createEmptyAppData,
} from './entityHelpers.js'
