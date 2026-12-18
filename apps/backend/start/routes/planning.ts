import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// Every planning route runs as the viewed-as member; the archive read is refused in view-as.

router
  .group(() => {
    router
      .group(() => {
        router.get('/', [controllers.Planning, 'show'])
        router
          .get('/archive', [controllers.PlanningArchive, 'show'])
          .use(middleware.masquerade({ marker: 'sensitive' }))
        router
          .get('/events', [controllers.PlanningEvents, 'show'])
          .use(middleware.masquerade({ marker: 'sensitive' }))
        router.post('/mutations', [controllers.PlanningMutations, 'store'])
      })
      .prefix('/companies/:companyId/planning')
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope({ planning: true }),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
