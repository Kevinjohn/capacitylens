import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// Company-scoped member administration and privacy routes.
router
  .group(() => {
    router
      .group(() => {
        router
          .get('/team', [controllers.Team, 'show'])
          .use(middleware.masquerade({ marker: 'sensitive' }))
        router
          .get('/audit-events', [controllers.CompanyAuditEvents, 'index'])
          .use(middleware.masquerade({ marker: 'sensitive' }))
        router
          .resource('members', controllers.Members)
          .only(['index', 'update'])
          .params({ members: 'userId' })
          .use('index', middleware.masquerade({ marker: 'sensitive' }))
        router.patch('/members/:userId/status', [controllers.MemberStatus, 'update'])
        router.delete('/members/:userId/sessions', [controllers.MemberSessions, 'destroy'])
      })
      .prefix('/companies/:companyId')
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
