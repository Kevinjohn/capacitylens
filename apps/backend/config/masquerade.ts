import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { defineConfig } from '@kevinjohn/adonisjs-masquerade'
import { LucidControlStore } from '@kevinjohn/adonisjs-masquerade/stores/lucid'

export default defineConfig({
  // The package opens the store when its runtime is first resolved, after the providers boot.
  store: async () => new LucidControlStore(db.connection()),
  // Transitions and diagnostics go to the application log; the logger service resolves at boot.
  logger: {
    info: (event) => logger.info(event, 'Masquerade transition'),
    error: (event) => logger.error(event, 'Masquerade diagnostic'),
  },
  durationSeconds: 900,
  maxDurationSeconds: 900,
  contextEnforcement: 'enforce',
  retention: { days: 365 },
})
