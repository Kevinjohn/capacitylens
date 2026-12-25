import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { serveSpaShell } from '#controllers/spa_fallback_controller'

/**
 * Recognises any path alias that `@adonisjs/static` (`serve-static`) could resolve to
 * `public/index.html`, including repeated slashes, percent-encoded slashes/characters, and
 * uppercase variants on case-insensitive filesystems.
 */
function isSpaIndexAlias(rawUrl: string): boolean {
  const rawPath = rawUrl.split('?', 1)[0]
  let decoded = rawPath
  try {
    decoded = decodeURIComponent(rawPath)
  } catch {
    return false
  }
  const normalized = decoded.replace(/\/+/g, '/').toLowerCase()
  return normalized === '/' || normalized === '/index.html'
}

/**
 * Intercepts `/` and `/index.html` (and their decoded/collapsed aliases) before `@adonisjs/static`
 * so every entry to the SPA shell receives the server-stamped installation default language and
 * localized pre-JS copy on `<html>`.
 */
export default class SpaShellMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    const method = request.method()
    if ((method === 'GET' || method === 'HEAD') && isSpaIndexAlias(request.url())) {
      return serveSpaShell(response)
    }
    await next()
  }
}
