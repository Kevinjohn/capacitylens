import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import {
  E_INVALID_CREDENTIALS,
  E_ACCOUNT_KIT_INVALID_SESSION,
} from '@kevinjohn/adonisjs-account-kit/errors'
import type { CurrentAccountInput, Trx } from '@kevinjohn/adonisjs-account-kit/types'
import InvalidCredentialsException from '#exceptions/invalid_credentials_exception'
import SignInRequiredException from '#exceptions/sign_in_required_exception'
import { AdmissionMembershipService } from '#services/membership/admission_membership_service'
import {
  PasswordSignInService,
  type PasswordSignInInput,
} from '#services/auth/password_sign_in_service'
import { buildUserProjection } from '#services/auth/user_projection'
import {
  CurrentActorService,
  type CurrentActor,
  type RequestSignIn,
} from '#services/auth/current_actor_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { FirstCompanySetupService } from '#services/first_company_setup_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import { MailDeliveryService } from '#services/mail_delivery_service'
import capacitylens from '#config/capacitylens'

/** The caller's sign-in: who is signed in, signing in with a password, and signing out. */
@inject()
export class SessionService {
  #passwordSignIn: PasswordSignInService
  #currentActor: CurrentActorService
  #admissionMemberships: AdmissionMembershipService
  #firstCompanySetup: FirstCompanySetupService
  #installationCompany: InstallationCompanyService
  #mailDelivery: MailDeliveryService
  #planningEvents: PlanningEventsService

  constructor(
    admissionMemberships: AdmissionMembershipService,
    passwordSignIn: PasswordSignInService,
    currentActor: CurrentActorService,
    firstCompanySetup: FirstCompanySetupService,
    installationCompany: InstallationCompanyService,
    mailDelivery: MailDeliveryService,
    planningEvents: PlanningEventsService
  ) {
    this.#admissionMemberships = admissionMemberships
    this.#passwordSignIn = passwordSignIn
    this.#currentActor = currentActor
    this.#firstCompanySetup = firstCompanySetup
    this.#installationCompany = installationCompany
    this.#mailDelivery = mailDelivery
    this.#planningEvents = planningEvents
  }

  /**
   * The signed-in identity and what it may reach: a confirmed address, admission, company setup
   * and membership decide between the limited screens and the schedule. A request without a valid
   * sign-in is refused with whether any identity exists yet.
   */
  async readSession(signIn: RequestSignIn) {
    try {
      return await this.#currentActor.withActor(
        signIn,
        ({ actor, trx }) => this.readSessionGates(actor, trx),
        { limited: true }
      )
    } catch (error) {
      // A missing session reads whether any identity exists for the 401 body.
      if (!(error instanceof E_ACCOUNT_KIT_INVALID_SESSION)) throw error
      throw new SignInRequiredException(await this.readSignInScreenOptions())
    }
  }

  /**
   * The session projection and its gates, read inside the caller's limited `withActor`
   * transaction. `readSession` and the boot read share it.
   */
  async readSessionGates(actor: CurrentActor, trx: Trx) {
    const admission = await this.#currentActor.requireAdmissionDecision(actor.userId, trx)
    const admitted = actor.emailVerified && admission.admitted
    let membershipRequired =
      admitted && (await this.#admissionMemberships.isMembershipRequired(actor.userId, trx))
    // An Owner or Admin's approval that granted no membership is granted on this read, while the
    // installation has one company.
    if (
      membershipRequired &&
      (await this.#admissionMemberships.grantMembershipMissedOnApproval(actor.userId, trx))
    ) {
      membershipRequired = false
    }
    return {
      user: buildUserProjection(actor),
      emailVerified: actor.emailVerified,
      admission,
      companySetupRequired:
        admitted && (await this.#firstCompanySetup.isFirstCompanySetupRequired(actor.userId, trx)),
      // Admitted but not yet a member: the person completes their membership explicitly.
      membershipRequired,
      defaultLanguage: capacitylens.defaultLanguage,
    }
  }

  /** Sign-in screen capabilities for a signed-out caller. */
  async readSignInScreenOptions() {
    const hasUsers = await this.#installationCompany.hasAnyIdentity()
    const mailConfigured = this.#mailDelivery.isMailConfigured()
    // Offered only when sign-up can complete: it needs mail and refuses until a company exists.
    const allowOpenSignUp =
      capacitylens.allowOpenSignUp &&
      mailConfigured &&
      hasUsers &&
      !(await this.#installationCompany.hasNoCompany())
    return {
      passwordResetEmail: mailConfigured,
      needsSetup: !hasUsers,
      allowOpenSignUp,
      defaultLanguage: capacitylens.defaultLanguage,
    }
  }

  /** Signs in with a password; wrong credentials answer the product's own refusal. */
  async signIn(signIn: RequestSignIn, logger: HttpContext['logger'], input: PasswordSignInInput) {
    try {
      return await this.#passwordSignIn.signInWithPassword(signIn, logger, input)
    } catch (error) {
      if (error instanceof E_INVALID_CREDENTIALS) {
        throw new InvalidCredentialsException()
      }
      throw error
    }
  }

  /**
   * Ends this sign-in while leaving the identity-wide view active in its other sessions. Signing out
   * without a session is a normal outcome, not a refusal. `storedUserId` is the user id the
   * request's session holds, which still names an idle-expired sign-in's registry row.
   */
  async signOut(signIn: RequestSignIn, storedUserId: unknown) {
    const signedIn = await this.#currentActor.getSignedInSession(signIn)
    const request = signIn.session.forRequest()
    let current: CurrentAccountInput | undefined
    try {
      current = await signIn.session.current()
    } catch (error) {
      if (!(error instanceof E_ACCOUNT_KIT_INVALID_SESSION)) throw error
      // An idle-expired sign-in fails `current` but still names its own registry row.
      const sessionHandle = request.strategy === 'session' ? request.previousHandle?.() : undefined
      if ((typeof storedUserId === 'string' || typeof storedUserId === 'number') && sessionHandle) {
        current = { userId: storedUserId, sessionHandle }
      }
    }
    await accountKit.authentication.revokeCredential(request, undefined, current)
    if (signedIn) this.#planningEvents.closeForSession(signedIn.sessionId)
  }
}
