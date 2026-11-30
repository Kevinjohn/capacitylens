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
            router.post('/invitations/:id/deliveries', [controllers.InvitationDeliveries, 'store'])
          })
          .prefix('/companies/:companyId')
          .use(middleware.companyScope())
      })
      .use([
        middleware.accountGate({ access: 'admitted' }),
        middleware.auth({ guards: ['web_effective'] }),
      ])
    router
      .group(() => {
        router.get('/preview', [controllers.InvitationLinks, 'show'])
        router.post('/acceptance', [controllers.InvitationAcceptances, 'store'])
      })
      .prefix('/invitations/:token')
      .where('token', /^[^/\s]+$/)
      .use(middleware.accountKitAccountBlocker())

    router
      .group(() => {
        router
          .group(() => {
            router.get('/', [controllers.Admission, 'show']).use(sensitive())
            router.get('/requests', [controllers.AdmissionRequests, 'index']).use(sensitive())
            router.post('/requests', [controllers.AdmissionRequests, 'store'])
            router.post('/requests/:userId/decisions', [controllers.AdmissionDecisions, 'store'])
          })
          .use([
            middleware.accountGate({ access: 'limited' }),
            middleware.auth({ guards: ['web_effective'] }),
          ])
        router
          .post('/membership', [controllers.Memberships, 'store'])
          .use([
            middleware.accountGate({ access: 'admitted' }),
            middleware.auth({ guards: ['web_effective'] }),
          ])
      })
      .prefix('/admission')

    router
      .group(() => {
        router.put('/', [controllers.MemberResourceLink, 'update'])
        router.delete('/', [controllers.MemberResourceLink, 'destroy'])
      })
      .prefix('/companies/:companyId/members/:userId/resource-link')
      .use([
        middleware.accountGate({ access: 'admitted' }),
        middleware.auth({ guards: ['web_effective'] }),
        middleware.companyScope(),
      ])
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
