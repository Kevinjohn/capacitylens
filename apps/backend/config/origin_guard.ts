// Unsafe requests are accepted only from the public URL's origin or a `CAPACITYLENS_CORS_ORIGIN`
// entry (a development server also trusts the dev launcher's lane origins); when that is unset
// outside production, the built-in `localhost` and `127.0.0.1` origins on ports 5173 and 5273 are
// trusted. With no Origin, only `Sec-Fetch-Site: same-origin` is accepted.
// `@kevinjohn/adonisjs-origin-guard` supplies the check, the origin parsers and the proxy trust
// that `config/app.ts` applies. Its middleware runs after the security headers and CORS
// (`start/kernel.ts`), so a refusal still carries the security headers.

import { defineConfig } from '@kevinjohn/adonisjs-origin-guard'
import { originEnvironment, publicOrigin } from '#config/public_origin'
import { corsOrigins } from '#config/cors'

/** Trusts unsafe requests from the public URL's origin or a configured CORS origin. */
export default defineConfig({
  publicOrigin: publicOrigin.origin,
  allowedOrigins: corsOrigins,
  environment: originEnvironment,
})
