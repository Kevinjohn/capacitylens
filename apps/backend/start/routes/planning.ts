import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { sensitive } from '@kevinjohn/adonisjs-masquerade/http'
import { controllers } from '#generated/controllers'

// Every planning route runs as the viewed-as member; the archive read is refused in view-as.

router
  .group(() => {
    router
      .group(() => {
        router.get('/', [controllers.Planning, 'show'])
        router
          .get('/archive', [controllers.Planning, 'archive'])
          .as('planning_archive.show')
          .use(sensitive())
        router.get('/events', [controllers.PlanningEvents, 'show']).use(sensitive())
        router.post('/mutations', [controllers.Planning, 'store']).as('planning_mutations.store')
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
