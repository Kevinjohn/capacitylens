import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import { defineConfig } from '@kevinjohn/adonisjs-masquerade'
import { LucidControlStore } from '@kevinjohn/adonisjs-masquerade/stores/lucid'
import type User from '#models/user'

/**
 * Who may view whom comes from the `capacitylens.masquerade_authority` binding the callbacks
 * provider registers. It is resolved when the package asks, never while this config loads.
 */
async function readPermissions() {
  const authority = await app.container.make('capacitylens.masquerade_authority')
  return authority.masqueradePermissions
}

export default defineConfig<User, HttpContext>({
  // The package opens the store when its runtime is first resolved, after the providers boot.
  store: async () => new LucidControlStore(db.connection()),
  // Transitions and diagnostics go to the application log; the logger service resolves at boot.
  logger: {
    info: (event) => logger.info(event, 'Masquerade transition'),
    error: (event) => logger.error(event, 'Masquerade diagnostic'),
  },
  permissions: {
    canMasquerade: async (input) => {
      const permissions = await readPermissions()
      return permissions.canMasquerade(input)
    },
    canUseRequest: async (input) => {
      const permissions = await readPermissions()
      return permissions.canUseRequest(input)
    },
  },
  // The browser app draws its own view-as banner.
  bar: false,
  durationSeconds: 900,
  maxDurationSeconds: 900,
  contextEnforcement: 'enforce',
  retention: { days: 365 },
})
