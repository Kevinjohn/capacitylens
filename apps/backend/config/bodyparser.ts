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
     * A large save is one batch. Matches the 6 MB proxy allowance, less headroom; the 1 MB default
     * refuses large saves. The import routes have their own limit, below.
     */
    limit: '5mb',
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
 * 21 MB on `/api/v1/import` only (DECISIONS.md departure 51).
 */
export const importJsonLimit = '20mb'

export default bodyParserConfig
