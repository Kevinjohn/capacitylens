import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    // Starting view-as requires a confirmed, admitted actor; ending stays on limited so an actor
    // whose admission was revoked mid-session can still exit.
    // The service compares the context token and refuses a second start itself, so a stale tab
    // gets E_MASQUERADE_CONTEXT_CHANGED rather than a blocker's E_MASQUERADE_ACTION_BLOCKED.
    router
      .post('/companies/:companyId/masquerade', [controllers.Masquerade, 'store'])
      .use([middleware.auth({ guards: ['web'], access: 'admitted' }), middleware.companyScope()])
    router
      .delete('/masquerade', [controllers.Masquerade, 'destroy'])
      .use(middleware.auth({ guards: ['web'], access: 'limited' }))
    router.get('/masquerade', [controllers.Masquerade, 'show'])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
