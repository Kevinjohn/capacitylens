import router from '@adonisjs/core/services/router'
import { controllers } from '#generated/controllers'

// The probes are outside the versioned API, so the API throttle does not count them.
router
  .group(() => {
    router.get('/live', [controllers.HealthChecks, 'live']).as('live')
    router.get('/ready', [controllers.HealthChecks, 'ready']).as('ready')
  })
  .prefix('/health')
  .as('health')
