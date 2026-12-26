import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { heavyThrottle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// Additive CSV preview and apply endpoints for people, clients and projects.
router
  .group(() => {
    router
      .group(() => {
        router.post('/preview', [controllers.CsvImportPreviews, 'store'])
        router.post('/', [controllers.CsvImports, 'store'])
      })
      .prefix('/companies/:companyId/csv-imports')
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(heavyThrottle)
