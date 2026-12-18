import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .group(() => {
        router
          .group(() => {
            router
              .get('/', [controllers.GettingStarted, 'show'])
              .use(middleware.masquerade({ marker: 'sensitive' }))
            router.put('/', [controllers.GettingStarted, 'update'])
          })
          .prefix('/getting-started')
        router.put('/orientation', [controllers.ProductOrientation, 'update'])
      })
      .prefix('/companies/:companyId')
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
