import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { heavyThrottle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .get('/companies/:companyId/export', [controllers.CompanyExport, 'show'])
      .use(heavyThrottle)
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
      .use(middleware.companyScope({ planning: true }))
  })
  .prefix(apiPrefix)
  .as('api')
