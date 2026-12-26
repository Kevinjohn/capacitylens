/*
|--------------------------------------------------------------------------
| HTTP kernel file
|--------------------------------------------------------------------------
|
| The HTTP kernel file is used to register the middleware with the server
| or the router.
|
*/

import router from '@adonisjs/core/services/router'
import server from '@adonisjs/core/services/server'

/**
 * The error handler is used to convert an exception
 * to a HTTP response.
 */
server.errorHandler(() => import('#exceptions/handler'))

/**
 * The server middleware stack runs middleware on all the HTTP
 * requests, even if there is no route registered for
 * the request URL.
 */
server.use([
  () => import('#middleware/request_logging_middleware'),
  // Security headers come first so static files and server-stack refusals carry them; Shield repeats them on routed responses.
  () => import('#middleware/security_headers_middleware'),
  // Serve `/` and `/index.html` with the installation default language before `@adonisjs/static` answers raw HTML.
  () => import('#middleware/spa_shell_middleware'),
  () => import('@adonisjs/static/static_middleware'),
  () => import('#middleware/force_json_response_middleware'),
  () => import('#middleware/container_bindings_middleware'),
  () => import('@adonisjs/cors/cors_middleware'),
  // After CORS, where Origin Guard's own configure step places it.
  () => import('@kevinjohn/adonisjs-origin-guard/origin_guard_middleware'),
])

/**
 * The router middleware stack runs middleware on all the HTTP
 * requests with a registered route.
 */
router.use([
  () => import('#middleware/body_parser_middleware'),
  () => import('#middleware/session_middleware'),
  () => import('@adonisjs/shield/shield_middleware'),
  () => import('@adonisjs/auth/initialize_auth_middleware'),
  // The Masquerade package's route rules: on a member route it admits the view-as mode, requires
  // the captured context on a write, and refuses writes and sensitive routes while a mode is active.
  () => import('@kevinjohn/adonisjs-masquerade/masquerade_context_middleware'),
])

/** Named middleware, applied where each route is registered. */
export const middleware = router.named({
  auth: () => import('#middleware/auth_middleware'),
  companyScope: () => import('#middleware/company_scope_middleware'),
  masquerade: () => import('@kevinjohn/adonisjs-masquerade/route_marker_middleware'),
  accountKitAccountBlocker: () =>
    import('@kevinjohn/adonisjs-masquerade/account-kit/account_blocker_middleware'),
})
