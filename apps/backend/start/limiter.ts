import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import limiter from '@adonisjs/limiter/services/main'
import capacitylens from '#config/capacitylens'
import {
  readApiLimit,
  readHeavyApiLimit,
  requestActorKey,
  requestClientKey,
} from '#services/auth/request_limit'

/** Keys a signed-in request by the real user (even in view-as), falling back to the client IP. */
async function resolveLimiterKey(ctx: HttpContext): Promise<string> {
  if (await ctx.auth.use('web').check()) {
    const user = ctx.auth.use('web').user
    if (user) return requestActorKey(user.id)
  }
  return requestClientKey(ctx.request.ip())
}

/** Builds a one-minute limiter keyed by the signed-in user or client address. */
async function buildThrottle(ctx: HttpContext, requests: number) {
  const key = await resolveLimiterKey(ctx)
  return limiter
    .allowRequests(requests)
    .every('1 minute')
    .usingKey(key)
    .limitExceeded((error) => {
      error.setMessage('Rate limit exceeded.')
    })
}

/** One request budget a minute per signed-in user or client address for the API; off when 0. */
export const throttle = limiter.define('api', (ctx) => {
  const requests = readApiLimit(capacitylens.rateLimit, app.inProduction)
  if (!requests) return limiter.noLimit()
  return buildThrottle(ctx, requests)
})

/** Tighter budget for heavy endpoints (import, export, anonymisation, example data); off when 0. */
export const heavyThrottle = limiter.define('api_heavy', (ctx) => {
  const requests = readHeavyApiLimit(capacitylens.rateLimit, app.inProduction)
  if (!requests) return limiter.noLimit()
  return buildThrottle(ctx, requests)
})
