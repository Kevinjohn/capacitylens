import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import capacitylens from '#config/capacitylens'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import SignUpClosedException from '#exceptions/sign_up_closed_exception'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { PasswordSignInService } from '#services/auth/password_sign_in_service'
import { signUpValidator } from '#validators/new_account'
import { requestData } from '#validators/request_rules'
import { InstallationCompanyService } from '#services/installation_company_service'
import { MailDeliveryService } from '#services/mail_delivery_service'

/** Open sign-up of a new account. */
@inject()
export default class NewAccountController {
  #passwordSignIn: PasswordSignInService
  #installationCompany: InstallationCompanyService
  #accountRequests: AccountRequestService
  #mailDelivery: MailDeliveryService

  constructor(
    passwordSignIn: PasswordSignInService,
    installationCompany: InstallationCompanyService,
    accountRequests: AccountRequestService,
    mailDelivery: MailDeliveryService
  ) {
    this.#passwordSignIn = passwordSignIn
    this.#installationCompany = installationCompany
    this.#accountRequests = accountRequests
    this.#mailDelivery = mailDelivery
  }

  /**
   * Open sign-up, when the operator enables it, creates a limited identity that still needs
   * a confirmed address and admission. The first identity always comes from the bootstrap invitation.
   */
  async store({ signIn, request, response, logger, serialize }: HttpContext) {
    const body = await request.validateUsing(signUpValidator, {
      data: requestData(request, request.body()),
    })
    const { email, name } = body
    if (!capacitylens.allowOpenSignUp || (await this.#installationCompany.hasNoCompany())) {
      throw new SignUpClosedException()
    }
    // The new address cannot be confirmed without email, so no account is created.
    if (!this.#mailDelivery.isMailConfigured()) throw new MailUnavailableException()
    try {
      await this.#accountRequests.registerAccount({
        email,
        password: body.password,
        registrationData: { name },
      })
    } catch (error) {
      // The account exists; only the confirmation email may be missing, and it can be resent.
      if (!isCommittedFailure(error)) throw error
      logger.warn({ code: 'SIGN_UP_FOLLOW_UP_FAILED' }, 'Sign-up follow-up failed')
    }
    try {
      return response.created(
        await serialize({
          user: await this.#passwordSignIn.signInWithPassword(signIn, logger, {
            email,
            password: body.password,
            clientAddress: request.ip(),
            userAgent: body.headers['user-agent'],
          }),
        })
      )
    } catch (error) {
      // The account exists, so a failed sign-in is logged and answered as sign-in required.
      logger.warn({ err: error }, 'Sign-in after registration failed')
      return response.accepted(await serialize({ accountCreated: true, signInRequired: true }))
    }
  }
}
