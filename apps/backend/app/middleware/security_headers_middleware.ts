import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { exposedResponseHeaders } from '#config/cors'
import { publicOrigin } from '#config/public_origin'
import { contentSecurityPolicy, strictTransportSecurity } from '#config/shield'
export default class SecurityHeadersMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    response.header('Cross-Origin-Embedder-Policy', 'require-corp')
    response.header('Cross-Origin-Opener-Policy', 'same-origin')
    response.header('Cross-Origin-Resource-Policy', 'same-origin')
    // Every answer, validation failures included, is kept out of shared caches and referrers, which
    // the reset, confirmation and invitation link routes rely on.
    response.header('Referrer-Policy', 'no-referrer')
    response.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    response.header('Access-Control-Expose-Headers', exposedResponseHeaders.join(', '))
    response.header('Cache-Control', 'no-store')
    response.header('Pragma', 'no-cache')
    // Shield runs only after a route matches, so static files and server-stack refusals get its headers here.
    response.header('X-Content-Type-Options', 'nosniff')
    response.header('X-Frame-Options', 'DENY')
    response.header('Content-Security-Policy', contentSecurityPolicy)
    if (publicOrigin.secure) response.header('Strict-Transport-Security', strictTransportSecurity)
    await next()
    const body = response.getBody()
    const contentType = response.getHeader('content-type')
    const isEventStream =
      typeof contentType === 'string' && contentType.startsWith('text/event-stream')
    if (
      !isEventStream &&
      request.url().startsWith('/api/') &&
      typeof body === 'object' &&
      body !== null &&
      !Buffer.isBuffer(body)
    ) {
      response.type('application/json')
    }
  }
}
