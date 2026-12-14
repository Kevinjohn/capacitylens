import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { heavyThrottle, throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .get('/state', [controllers.CompanyState, 'show'])
      .use([throttle, middleware.auth({ guards: ['web_effective'], access: 'admitted' })])
    router
      .get('/companies/:companyId/export', [controllers.CompanyExport, 'show'])
      .use([
        heavyThrottle,
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope({ planning: true }),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
