import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { heavyThrottle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// The import preview and apply endpoints.
router
  .group(() => {
    router
      .group(() => {
        router.post('/preview', [controllers.Imports, 'preview']).as('import_previews.store')
        router.post('/', [controllers.Imports, 'store'])
      })
      .prefix('/import')
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
  })
  .prefix(apiPrefix)
  .as('api')
  .use(heavyThrottle)
