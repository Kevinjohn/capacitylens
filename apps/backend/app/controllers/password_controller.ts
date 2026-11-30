import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { isCommittedFailure } from '@kevinjohn/adonisjs-account-kit/errors'
import CredentialUpdateCommittedException from '#exceptions/credential_update_committed_exception'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import { changePasswordValidator } from '#validators/password'

/** The signed-in identity's password. */
@inject()
export default class PasswordController {
  #accountRequests: AccountRequestService

  constructor(accountRequests: AccountRequestService) {
    this.#accountRequests = accountRequests
  }

  /** Changes the password and ends every sign-in, this one included. */
  async update({ auth, request, serialize }: HttpContext) {
    const body = await request.validateUsing(changePasswordValidator, {
      data: request.body(),
    })
    const account = auth.use('web').getUserOrFail()
    try {
      await this.#accountRequests.changePassword({
        actorId: account.id,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
      })
    } catch (error) {
      if (!isCommittedFailure(error)) throw error
      // A committed change still ends the session before reporting 503.
      await auth.use('web').forRequest().terminate()
      throw new CredentialUpdateCommittedException()
    }
    await auth.use('web').forRequest().terminate()
    return serialize({ ok: true, signedOut: true })
  }
}
