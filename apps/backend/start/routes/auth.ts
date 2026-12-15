import router from '@adonisjs/core/services/router'
import { apiPrefix } from '#start/api'
import { throttle } from '#start/limiter'
import { middleware } from '#start/kernel'
import { controllers } from '#generated/controllers'

// A secret link token travels in the request body, never the URL, so its read is a POST to the
// link's `preview` and spending it is a PUT on the singular resource.
router
  .group(() => {
    router
      .group(() => {
        router
          .group(() => {
            router.get('/me', [controllers.Session, 'show'])
            router.post('/account', [controllers.Account, 'store']).as('new_account.store')
            router.post('/session', [controllers.Session, 'store'])
            router
              .group(() => {
                router
                  .post('/requests', [controllers.PasswordResets, 'store'])
                  .as('password_reset_requests.store')
                router.post('/preview', [controllers.PasswordResets, 'show'])
                router.put('/', [controllers.PasswordResets, 'update'])
              })
              .prefix('/password-reset')
            router
              .group(() => {
                router.post('/preview', [controllers.EmailVerifications, 'show'])
                router.put('/', [controllers.EmailVerifications, 'update'])
              })
              .prefix('/email-verification')
            router
              .group(() => {
                router
                  .post('/password-confirmation', [controllers.Account, 'confirmPassword'])
                  .as('password_confirmations.store')
                router
                  .put('/password', [controllers.Account, 'updatePassword'])
                  .as('password.update')
                router.patch('/account', [controllers.Account, 'update'])
                router.delete('/account', [controllers.Account, 'destroy'])
                router
                  .post('/email-verification/requests', [controllers.EmailVerifications, 'store'])
                  .as('email_verification_requests.store')
              })
              .use(middleware.auth({ guards: ['web'] }))
          })
          .use(middleware.accountKitAccountBlocker())
        router.delete('/session', [controllers.Session, 'destroy'])
      })
      .prefix('/auth')
  })
  .prefix(apiPrefix)
  .as('api')
  .use(throttle)
