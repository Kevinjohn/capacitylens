import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .group(() => {
        router.post('/installation/company', [controllers.FirstCompanySetup, 'store'])
        router
          .get('/companies', [controllers.Companies, 'index'])
          .use(middleware.masquerade({ marker: 'sensitive' }))
        router.post('/companies', [controllers.Companies, 'store'])
      })
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
