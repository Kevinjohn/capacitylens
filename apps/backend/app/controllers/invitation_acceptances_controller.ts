import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { PasswordSignInService } from '#services/auth/password_sign_in_service'
import { acceptInvitationSignUpValidator } from '#validators/invitation'
import { requestData } from '#validators/request_rules'

/** Accepting an invitation by creating the invited identity. */
@inject()
export default class InvitationAcceptancesController {
  #passwordSignIn: PasswordSignInService
  #accountRequests: AccountRequestService

  constructor(passwordSignIn: PasswordSignInService, accountRequests: AccountRequestService) {
    this.#passwordSignIn = passwordSignIn
    this.#accountRequests = accountRequests
  }

  /**
   * Creates the invited identity with a password and signs it in. The Kit refuses an address that
   * already has an account; a repeated request after a lost response gets the invalid-link answer
   * and the person signs in instead.
   */
  async store({ signIn, request, response, logger, serialize }: HttpContext) {
    const body = await request.validateUsing(acceptInvitationSignUpValidator, {
      data: requestData(request, request.body()),
    })
    const { name } = body
    let email: string
    try {
      const user = await this.#accountRequests.acceptInvitation({
        token: body.params.token,
        password: body.password,
        registrationData: { name },
      })
      email = user.email
    } catch (error) {
      // The identity exists; only a follow-up failed, so the person signs in rather than retrying.
      if (isCommittedFailure(error)) {
        return response.accepted(await serialize({ accepted: true, signInRequired: true }))
      }
      throw error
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
      logger.warn({ err: error }, 'Sign-in after invitation acceptance failed')
      return response.accepted(await serialize({ accepted: true, signInRequired: true }))
    }
  }
}
