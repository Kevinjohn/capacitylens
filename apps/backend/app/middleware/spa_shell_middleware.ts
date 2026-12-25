import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { serveSpaShell } from '#controllers/spa_fallback_controller'

/**
 * Intercepts `/` and `/index.html` before `@adonisjs/static` so every entry to the SPA shell
 * receives the server-stamped installation default language on `<html>`.
 */
export default class SpaShellMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    const method = request.method()
    const path = request.url().split('?', 1)[0]
    if ((method === 'GET' || method === 'HEAD') && (path === '/' || path === '/index.html')) {
      return serveSpaShell(response)
    }
    await next()
  }
}
