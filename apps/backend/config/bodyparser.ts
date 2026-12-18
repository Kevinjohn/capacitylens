import { defineConfig } from '@adonisjs/core/bodyparser'
import type { BodyParserConfig } from '@adonisjs/bodyparser/types'

const bodyParserConfig: BodyParserConfig = defineConfig({
  allowedMethods: ['POST', 'PUT', 'PATCH', 'DELETE'],

  form: {
    convertEmptyStringsToNull: false,
    types: ['application/x-www-form-urlencoded'],
  },

  json: {
    convertEmptyStringsToNull: false,

    /**
     * Matches the AdonisJS 1 MB default (under the 2 MB proxy allowance). The import routes use
     * their own 20 MB limit below.
     */
    limit: '1mb',
  },

  multipart: {
    autoProcess: false,
    convertEmptyStringsToNull: false,
    processManually: [],
    limit: '1mb',
    types: [],
  },
})

/**
 * The JSON limit of the import preview and import routes, which each read one whole company export.
 * The large planning benchmark company exports at about 16 MiB of compact JSON. The proxies allow
 * 21 MB on the two import routes only.
 */
export const importJsonLimit = '20mb'

export default bodyParserConfig
