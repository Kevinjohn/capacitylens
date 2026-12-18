import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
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
              .use('index', middleware.masquerade({ marker: 'sensitive' }))
            router.post('/invitations/:id/deliveries', [controllers.InvitationDeliveries, 'store'])
          })
          .prefix('/companies/:companyId')
          .use(middleware.companyScope())
      })
      .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
    router
      .group(() => {
        router.post('/preview', [controllers.InvitationLinks, 'show'])
        router.post('/acceptance', [controllers.InvitationAcceptances, 'store'])
      })
      .prefix('/invitations')
      .use(middleware.accountKitAccountBlocker())

    router
      .group(() => {
        router
          .group(() => {
            router
              .get('/', [controllers.Admission, 'show'])
              .use(middleware.masquerade({ marker: 'sensitive' }))
            router
              .resource('requests', controllers.AdmissionRequests)
              .as('admission_requests')
              .apiOnly()
              .only(['store'])
          })
          .use(middleware.auth({ guards: ['web_effective'], access: 'limited' }))
        router
          .group(() => {
            // Listing and deciding both require the confirmed address and admission the Team &
            // access read requires.
            router
              .resource('requests', controllers.AdmissionRequests)
              .as('admission_requests')
              .apiOnly()
              .only(['index'])
              .use('index', middleware.masquerade({ marker: 'sensitive' }))
            router.post('/requests/:userId/decisions', [controllers.AdmissionDecisions, 'store'])
            router.post('/membership', [controllers.Memberships, 'store'])
          })
          .use(middleware.auth({ guards: ['web_effective'], access: 'admitted' }))
      })
      .prefix('/admission')

    router
      .group(() => {
        router.put('/', [controllers.MemberResourceLink, 'update'])
        router.delete('/', [controllers.MemberResourceLink, 'destroy'])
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
