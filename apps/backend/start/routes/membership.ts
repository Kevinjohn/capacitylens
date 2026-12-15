import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { sensitive } from '@kevinjohn/adonisjs-masquerade/http'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// Company-scoped member administration and privacy routes.
router
  .group(() => {
    router
      .group(() => {
        router.get('/team', [controllers.Members, 'showTeam']).as('team.show').use(sensitive())
        router
          .resource('members', controllers.Members)
          .only(['index', 'update'])
          .params({ members: 'userId' })
          .use('index', sensitive())
        router.put('/member-sign-in-tracking', [controllers.MemberSignInTracking, 'update'])
        router
          .patch('/members/:userId/status', [controllers.Members, 'updateStatus'])
          .as('member_status.update')
        router
          .delete('/members/:userId/sessions', [controllers.Members, 'destroySessions'])
          .as('member_sessions.destroy')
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
