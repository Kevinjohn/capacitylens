import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { sensitive } from '@kevinjohn/adonisjs-masquerade/http'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .group(() => {
        router
          .post('/installation/company', [controllers.Companies, 'store'])
          .as('first_company_setup.store')
        router.get('/companies', [controllers.Companies, 'index']).use(sensitive())
      })
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
