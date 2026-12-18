import app from '@adonisjs/core/services/app'
import FrameworkBodyParser from '@adonisjs/core/bodyparser_middleware'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { BodyParserConfig } from '@adonisjs/bodyparser/types'
import { importJsonLimit } from '#config/bodyparser'

/** The routes that read a whole company export. */
const IMPORT_ROUTES = new Set(['api.import_previews.store', 'api.imports.store'])

const config = app.config.get<BodyParserConfig>('bodyparser')
const defaultParser = new FrameworkBodyParser(config)
const importParser = new FrameworkBodyParser({
  ...config,
  json: { ...config.json, limit: importJsonLimit },
})

/**
 * The framework body parser, with a larger JSON limit on the import routes only. The framework
 * parser takes one limit for every route (specs/decisions.md, AdonisJS framework departures).
 */
export default class BodyParserMiddleware {
  handle(ctx: HttpContext, next: NextFn) {
    const name = ctx.route?.name
    const parser = name && IMPORT_ROUTES.has(name) ? importParser : defaultParser
    return parser.handle(ctx, next)
  }
}
