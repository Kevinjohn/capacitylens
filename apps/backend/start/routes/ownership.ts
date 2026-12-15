import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// The atomic company ownership handover.
router
  .group(() => {
    router
      .group(() => {
        router
          .post('/companies/:companyId/ownership-transfer', [
            controllers.Companies,
            'transferOwnership',
          ])
          .as('ownership_transfers.store')
      })
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
