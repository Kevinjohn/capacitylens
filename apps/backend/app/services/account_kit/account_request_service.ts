import { inject } from '@adonisjs/core'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import type { Trx } from '@kevinjohn/adonisjs-account-kit/types'
import {
  E_ACCOUNT_KIT_EMAIL_ALREADY_REGISTERED,
  E_ACCOUNT_KIT_IDENTITY_NOT_CONFIRMED,
  E_ACCOUNT_KIT_INVALID_SESSION,
  E_ACCOUNT_KIT_INVALID_TOKEN,
  E_ACCOUNT_KIT_REGISTRATION_EMAIL_ALREADY_REGISTERED,
  isCommittedFailure,
} from '@kevinjohn/adonisjs-account-kit/errors'
import User from '#models/user'
import CredentialUpdateCommittedException from '#exceptions/credential_update_committed_exception'
import CurrentPasswordIncorrectException from '#exceptions/current_password_incorrect_exception'
import EmailInUseException from '#exceptions/email_in_use_exception'
import FirstCompanyPendingException from '#exceptions/first_company_pending_exception'
import InvalidLinkException from '#exceptions/invalid_link_exception'
import SignUpClosedException from '#exceptions/sign_up_closed_exception'
import VerificationCommittedException from '#exceptions/verification_committed_exception'
import { InstallationCompanyService } from '#services/installation_company_service'

type Kit = typeof accountKit

function refuseWrongPassword(error: unknown) {
  if (error instanceof E_ACCOUNT_KIT_IDENTITY_NOT_CONFIRMED) {
    return new CurrentPasswordIncorrectException()
  }
}

/** Account Kit requests whose refusals the product answers with its own exceptions. */
@inject()
export class AccountRequestService {
  #installationCompany: InstallationCompanyService

  constructor(installationCompany: InstallationCompanyService) {
    this.#installationCompany = installationCompany
  }

  /** Changes a signed-in identity's password; a wrong current password is the product's refusal. */
  changePassword(input: Parameters<Kit['emailPasswordManagement']['changePassword']>[0]) {
    return this.#answerRefusals(
      accountKit.emailPasswordManagement.changePassword(input),
      refuseWrongPassword
    )
  }

  /** Deletes an identity's account data; a wrong current password is the product's refusal. */
  deleteAccountData(input: Parameters<Kit['accountData']['delete']>[0]) {
    return this.#answerRefusals(accountKit.accountData.delete(input), refuseWrongPassword)
  }

  /**
   * Updates the signed-in identity's display name inside Account Kit's locked session transaction
   * so a concurrent session revocation, credential change or account deletion is observed first.
   */
  updateDisplayName(input: Parameters<Kit['authentication']['withCurrent']>[0], name: string) {
    return accountKit.authentication.withCurrent(input, async ({ account, signInId, trx }) => {
      if (signInId === undefined) throw new E_ACCOUNT_KIT_INVALID_SESSION()
      const user = await User.query({ client: trx }).where('id', String(account.id)).first()
      if (!user) throw new E_ACCOUNT_KIT_INVALID_SESSION()
      const previousName = user.displayName
      if (previousName === name) {
        return { changed: false, email: user.email, previousName, name }
      }
      user.displayName = name
      await user.useTransaction(trx).save()
      return { changed: true, email: user.email, previousName, name }
    })
  }

  /** Spends a reset link to set a new password; a committed reset whose follow-up failed is a 503. */
  resetPassword(input: Parameters<Kit['passwordReset']['reset']>[0]) {
    return this.#answerRefusals(accountKit.passwordReset.reset(input), (error) => {
      if (error instanceof E_ACCOUNT_KIT_INVALID_TOKEN) return new InvalidLinkException()
      if (isCommittedFailure(error)) return new CredentialUpdateCommittedException()
    })
  }

  /** Spends a confirmation link; a committed confirmation whose follow-up failed is a 503. */
  completeEmailVerification(input: Parameters<Kit['emailVerification']['complete']>[0]) {
    return this.#answerRefusals(accountKit.emailVerification.complete(input), (error) => {
      if (error instanceof E_ACCOUNT_KIT_INVALID_TOKEN) return new InvalidLinkException()
      if (isCommittedFailure(error)) return new VerificationCommittedException()
    })
  }

  /**
   * Registers an open sign-up. Before the first company exists, open sign-up answers as closed
   * rather than naming the invited first Owner; a committed failure reaches the caller as it is.
   */
  registerAccount(input: Parameters<Kit['registration']['register']>[0]) {
    return this.#answerRefusals(
      accountKit.registration.register(input, (_candidate, trx) =>
        this.#admitOnceFirstCompanyExists(trx)
      ),
      (error) => {
        if (error instanceof FirstCompanyPendingException) return new SignUpClosedException()
        if (error instanceof E_ACCOUNT_KIT_REGISTRATION_EMAIL_ALREADY_REGISTERED) {
          return new EmailInUseException()
        }
      }
    )
  }

  /** Accepts an invitation by creating its identity; a committed failure reaches the caller as it is. */
  acceptInvitation(input: Parameters<Kit['invitations']['accept']>[0]) {
    return this.#answerRefusals(accountKit.invitations.accept(input), (error) => {
      if (error instanceof E_ACCOUNT_KIT_INVALID_TOKEN) return new InvalidLinkException()
      if (error instanceof E_ACCOUNT_KIT_EMAIL_ALREADY_REGISTERED) {
        return new EmailInUseException()
      }
    })
  }

  /**
   * Admits an open sign-up only once the first company exists, read in the registration
   * transaction so the check and the insert see the same companies.
   */
  async #admitOnceFirstCompanyExists(trx: Trx) {
    if (await this.#installationCompany.hasNoCompany(trx)) throw new FirstCompanyPendingException()
  }

  /**
   * Awaits an Account Kit call and throws the product exception `refusal` names for its error, or
   * the error itself when `refusal` names none.
   */
  async #answerRefusals<T>(call: Promise<T>, refusal: (error: unknown) => Error | undefined) {
    try {
      return await call
    } catch (error) {
      throw refusal(error) ?? error
    }
  }
}
