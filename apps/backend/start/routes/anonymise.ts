import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { heavyThrottle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .group(() => {
        router
          .post('/anonymisation', [controllers.Anonymisations, 'storeCompany'])
          .as('company_anonymisations.store')
        router
          .post('/resources/:id/anonymisation', [controllers.Anonymisations, 'storeResource'])
          .as('resource_anonymisations.store')
      })
      .prefix('/companies/:companyId')
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(heavyThrottle)
