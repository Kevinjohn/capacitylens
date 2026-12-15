import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { heavyThrottle, throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .get('/state', [controllers.CompanyState, 'show'])
      .use(throttle)
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
    router
      .get('/companies/:companyId/export', [controllers.Companies, 'exportData'])
      .as('company_export.show')
      .use(heavyThrottle)
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
      .use(middleware.companyScope({ planning: true }))
  })
  .prefix(apiPrefix)
  .as('api')
