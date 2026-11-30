import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { inspectResetValidator, resetPasswordValidator } from '#validators/password_reset'

/** A password reset link: whether it is still usable, and spending it to set a new password. */
@inject()
export default class PasswordResetsController {
  #accountRequests: AccountRequestService

  constructor(accountRequests: AccountRequestService) {
    this.#accountRequests = accountRequests
  }

  /** Reports whether a reset link is still usable without spending it. */
  async show({ request, serialize }: HttpContext) {
    const body = await request.validateUsing(inspectResetValidator, {
      data: request.body(),
    })
    return serialize({
      valid: await accountKit.passwordReset.inspect({ token: body.token }),
    })
  }

  /** Every sign-in, including any on this device, ends with the old password. */
  async update({ request, serialize }: HttpContext) {
    const body = await request.validateUsing(resetPasswordValidator, {
      data: request.body(),
    })
    await this.#accountRequests.resetPassword({ token: body.token, password: body.newPassword })
    return serialize({ ok: true })
  }
}
