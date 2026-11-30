import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import {
  completeVerificationValidator,
  inspectVerificationValidator,
} from '#validators/verification'

/** Address confirmation for a signed-in identity, reachable before admission: spending the link. */
@inject()
export default class EmailVerificationsController {
  #accountRequests: AccountRequestService

  constructor(accountRequests: AccountRequestService) {
    this.#accountRequests = accountRequests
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
