import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { MailDeliveryService } from '#services/mail_delivery_service'
import {
  completeVerificationValidator,
  inspectVerificationValidator,
} from '#validators/verification'

/** Address confirmation for a signed-in identity, reachable before admission: sending and spending the link. */
@inject()
export default class EmailVerificationsController {
  #accountRequests: AccountRequestService
  #mailDelivery: MailDeliveryService

  constructor(accountRequests: AccountRequestService, mailDelivery: MailDeliveryService) {
    this.#accountRequests = accountRequests
    this.#mailDelivery = mailDelivery
  }

  /** Sends a confirmation email for the signed-in identity. */
  async store({ auth, logger, serialize }: HttpContext) {
    if (!this.#mailDelivery.isMailConfigured()) throw new MailUnavailableException()
    const account = auth.use('web').getUserOrFail()
    try {
      return serialize({
        result: await accountKit.emailVerification.send({ userId: account.id }),
      })
    } catch (error) {
      // A committed address whose email failed is logged before answering 503.
      if (!isCommittedFailure(error)) throw error
      logger.warn({ code: 'VERIFICATION_DELIVERY_FAILED' }, 'Verification delivery failed')
      throw new MailUnavailableException(
        'The confirmation email could not be sent. Try again later.'
      )
    }
  }

  /** Reports whether a confirmation link is still usable without spending it. */
  async show({ request, serialize }: HttpContext) {
    const body = await request.validateUsing(inspectVerificationValidator, {
      data: request.body(),
    })
    return serialize({
      valid: await accountKit.emailVerification.inspect({ token: body.token }),
    })
  }

  /**
   * Spends the link, confirms the address and sets the chosen password. Holding the link already
   * proves the mailbox, which could reset the password anyway.
   */
  async update({ request, serialize }: HttpContext) {
    const body = await request.validateUsing(completeVerificationValidator, {
      data: request.body(),
    })
    await this.#accountRequests.completeEmailVerification({
      token: body.token,
      password: body.password,
    })
    return serialize({ result: 'verified' })
  }
}
