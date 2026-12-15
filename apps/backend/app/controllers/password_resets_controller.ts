import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { E_ACCOUNT_KIT_THROTTLED } from '@kevinjohn/adonisjs-account-kit/errors'
import PasswordRecoveryUnavailableException from '#exceptions/password_recovery_unavailable_exception'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { MailDeliveryService } from '#services/mail_delivery_service'
import { inspectResetValidator, resetPasswordValidator } from '#validators/password_reset'
import { requestResetValidator } from '#validators/password_reset_request'

/** Password reset requests, link previews and spending a reset link to set a new password. */
@inject()
export default class PasswordResetsController {
  #accountRequests: AccountRequestService
  #mailDelivery: MailDeliveryService

  constructor(accountRequests: AccountRequestService, mailDelivery: MailDeliveryService) {
    this.#accountRequests = accountRequests
    this.#mailDelivery = mailDelivery
  }

  /** Requests a password reset link by email. */
  async store({ request, logger, serialize }: HttpContext) {
    const { email } = await request.validateUsing(requestResetValidator, {
      data: request.body(),
    })
    if (!this.#mailDelivery.isMailConfigured()) throw new PasswordRecoveryUnavailableException()
    try {
      await accountKit.passwordReset.request({ email, clientKey: request.ip() })
    } catch (error) {
      if (error instanceof E_ACCOUNT_KIT_THROTTLED) throw error
      // Public recovery does not disclose recipient or delivery state.
      logger.error({ err: error }, 'Password recovery request failed')
    }
    return serialize({ ok: true })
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
