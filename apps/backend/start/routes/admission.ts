import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { sensitive } from '@kevinjohn/adonisjs-masquerade/http'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// Invitation, admission and member resource routes.
router
  .group(() => {
    router
      .group(() => {
        router.post('/invitations', [controllers.Invitations, 'store'])
        router
          .group(() => {
            router
              .resource('invitations', controllers.Invitations)
              .apiOnly()
              .only(['index', 'destroy'])
              .use('index', sensitive())
            router
              .post('/invitations/:id/deliveries', [controllers.Invitations, 'deliver'])
              .as('invitation_deliveries.store')
          })
          .prefix('/companies/:companyId')
          .use(middleware.companyScope())
      })
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
    router
      .group(() => {
        router.post('/preview', [controllers.Invitations, 'preview']).as('invitation_links.show')
        router
          .post('/acceptance', [controllers.Invitations, 'accept'])
          .as('invitation_acceptances.store')
      })
      .prefix('/invitations')
      .use(middleware.accountKitAccountBlocker())

    router
      .group(() => {
        router
          .group(() => {
            router.get('/', [controllers.Admission, 'show']).use(sensitive())
            router
              .post('/requests', [controllers.Admission, 'storeRequest'])
              .as('admission_requests.store')
          })
          .use(middleware.auth({ guards: ['web_effective'], access: 'limited' }))
        router
          .group(() => {
            // Listing and deciding both require the confirmed address and admission the Team &
            // access read requires.
            router
              .get('/requests', [controllers.Admission, 'indexRequests'])
              .as('admission_requests.index')
              .use(sensitive())
            router
              .post('/requests/:userId/decisions', [controllers.Admission, 'storeDecision'])
              .as('admission_decisions.store')
            router
              .post('/membership', [controllers.Admission, 'storeMembership'])
              .as('memberships.store')
          })
          .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
      })
      .prefix('/admission')

    router
      .group(() => {
        router
          .put('/', [controllers.Members, 'updateResourceLink'])
          .as('member_resource_link.update')
        router
          .delete('/', [controllers.Members, 'destroyResourceLink'])
          .as('member_resource_link.destroy')
      })
      .prefix('/companies/:companyId/members/:userId/resource-link')
      .use([
        middleware.auth({ guards: ['web_effective'], access: 'admitted' }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
