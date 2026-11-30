import { assert } from '@japa/assert'
import { apiClient } from '@japa/api-client'
import { authApiClient } from '@adonisjs/auth/plugins/api_client'
import { dbAssertions } from '@adonisjs/lucid/plugins/db'
import app from '@adonisjs/core/services/app'
import type { Config } from '@japa/runner/types'
import { pluginAdonisJS } from '@japa/plugin-adonisjs'
import testUtils from '@adonisjs/core/services/test_utils'
import type { Registry } from '#generated_client/registry/schema'
import { createServer } from 'node:http'
import { configureNodeServer } from '#start/resource_limits'
import { loginAsSession } from '#tests/helpers/login_as_session'
import logger from '@adonisjs/core/services/logger'

/**
 * This file is imported by the "bin/test.ts" entrypoint file
 */
declare module '@japa/api-client/types' {
  interface RoutesRegistry extends Registry {}
}

/**
 * This file is imported by the "bin/test.ts" entrypoint file
 */

/**
 * Configure Japa plugins in the plugins array.
 * Learn more - https://japa.dev/docs/runner-config#plugins-optional
 */
export const plugins: Config['plugins'] = [
  assert(),
  pluginAdonisJS(app),
  dbAssertions(app),
  apiClient(),
  loginAsSession(app),
  authApiClient(app),
]

/**
 * Configure lifecycle function to run before and after all the
 * tests.
 *
 * The setup functions are executed before all the tests
 * The teardown functions are executed after all the tests
 */
export const runnerHooks: Required<Pick<Config, 'setup' | 'teardown'>> = {
  setup: [],
  teardown: [],
}

/**
 * Configure suites by tapping into the test suite instance.
 * Learn more - https://japa.dev/docs/test-suites#lifecycle-hooks
 */
export const configureSuite: Config['configureSuite'] = (suite) => {
  // A test's `using` capture is not disposed when the test times out; release it here instead.
  const releaseMailCapture = async () => {
    const identities = await import('#tests/helpers/identities')
    identities.releaseMailCapture()
  }
  suite.onTest((test) => test.teardown(releaseMailCapture))
  suite.onGroup((group) => group.each.teardown(releaseMailCapture))
  if (['browser', 'functional', 'e2e'].includes(suite.name)) {
    return suite.setup(() =>
      testUtils
        .httpServer()
        .start((handler) =>
          configureNodeServer(createServer(handler), (entry) => logger.warn(entry))
        )
    )
  }
}
