import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { controllers } from '#generated/controllers'

router
  .group(() => {
    router.get('/bootstrap', [controllers.Bootstrap, 'show'])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
