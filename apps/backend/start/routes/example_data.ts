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
          .post('/companies/:companyId/example-data', [controllers.Companies, 'seedExampleData'])
          .as('example_data.store')
      })
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(heavyThrottle)
