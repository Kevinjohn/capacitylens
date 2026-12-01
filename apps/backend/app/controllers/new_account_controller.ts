import { randomBytes } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import capacitylens from '#config/capacitylens'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import SignUpClosedException from '#exceptions/sign_up_closed_exception'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { signUpValidator } from '#validators/new_account'
import { requestData } from '#validators/request_rules'
import { InstallationCompanyService } from '#services/installation_company_service'
import { MailDeliveryService } from '#services/mail_delivery_service'

/** Open sign-up of a new account. */
@inject()
export default class NewAccountController {
  #installationCompany: InstallationCompanyService
  #accountRequests: AccountRequestService
  #mailDelivery: MailDeliveryService

  constructor(
    installationCompany: InstallationCompanyService,
    accountRequests: AccountRequestService,
    mailDelivery: MailDeliveryService
  ) {
    this.#installationCompany = installationCompany
    this.#accountRequests = accountRequests
    this.#mailDelivery = mailDelivery
  }

  /**
   * Open sign-up, when the operator enables it, creates an unconfirmed identity from an address and
   * a name and emails the confirmation link, where the person chooses their password. Nobody is
   * signed in: someone who submits another person's address gets no password and no session. The
   * identity still needs a confirmed address and admission. The first identity always comes from
   * the bootstrap invitation.
   */
  async store({ request, response, logger, serialize }: HttpContext) {
    const { email, name } = await request.validateUsing(signUpValidator, {
      data: requestData(request, request.body()),
    })
    if (!capacitylens.allowOpenSignUp || (await this.#installationCompany.hasNoCompany())) {
      throw new SignUpClosedException()
    }
    // The new address cannot be confirmed without email, so no account is created.
    if (!this.#mailDelivery.isMailConfigured()) throw new MailUnavailableException()
    // A random password nobody knows keeps the account unusable until confirmation replaces it.
    const placeholderPassword = randomBytes(32).toString('base64url')
    try {
      await this.#accountRequests.registerAccount({
        email,
        password: placeholderPassword,
        registrationData: { name },
      })
    } catch (error) {
      // The account exists; only the confirmation email may be missing, and it can be resent.
      if (!isCommittedFailure(error)) throw error
      logger.warn({ code: 'SIGN_UP_FOLLOW_UP_FAILED' }, 'Sign-up follow-up failed')
      return response.accepted(await serialize({ verificationSent: false }))
    }
    return response.accepted(await serialize({ verificationSent: true }))
  }
}
