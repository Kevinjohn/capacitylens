import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import {
  E_ACCOUNT_KIT_INVALID_SESSION,
  E_ACCOUNT_KIT_UNVERIFIED_EMAIL,
} from '@kevinjohn/adonisjs-account-kit/errors'
import type {
  AuthenticationGuard,
  CurrentAccountInput,
  Trx,
} from '@kevinjohn/adonisjs-account-kit/types'
import { users } from '#services/account_kit/account_users'
import User from '#models/user'
import { errors as masqueradeErrors } from '@kevinjohn/adonisjs-masquerade'
import type { ResolvedContext } from '@kevinjohn/adonisjs-masquerade'
import type { KitContext } from '@kevinjohn/adonisjs-confirm-action-with-password'

/**
 * What a service reads from the request's sign-in guards, which the HTTP context's `signIn`
 * property takes from `auth` so an action hands them on instead of the authenticator.
 */
export interface RequestSignIn {
  /** Account Kit's session guard: the signed-in person and the request's sign-in handle. */
  session: {
    current(): Promise<CurrentAccountInput>
    forRequest(): AuthenticationGuard<undefined>
  }
  /** Masquerade's effective guard, which holds the view-as context admitted for this request. */
  effective: {
    authenticationAttempted: boolean
    authenticate(): Promise<unknown>
    readonly context: ResolvedContext | undefined
  }
}

/** The signed-in user, as the Account Kit verified it in the current transaction. */
export interface CurrentActor {
  userId: string
  /** The caller's Account Kit sign-in row; session-bound product rows cascade from it. */
  sessionId: number
  email: string
  displayName: string | null
  /** False until the address is confirmed; only limited routes see such an actor. */
  emailVerified: boolean
  /** The Masquerade package's admission for a member route, captured before the transaction. */
  masqueradeContext?: ResolvedContext
}

/** What `withActor` hands its callback: the verified actor, its transaction and the Kit context. */
export interface ActorTransactionContext {
  trx: Trx
  actor: CurrentActor
  /** The Account Kit context `withCurrent` verified; a password confirmation spends against it. */
  kitContext: KitContext
}

/** The signed-in actor, verified in the Account Kit's transaction. */
export class CurrentActorService {
  /** Account Admission's decision for an account, read under the lock `trx` already holds. */
  async requireAdmissionDecision(userId: string | number, trx: Trx) {
    const user = await users.findById(userId, trx)
    if (!user) throw new E_ACCOUNT_KIT_INVALID_SESSION()
    return admission.decide(user, trx)
  }

  /** Requires the confirmed address and admission shared by product and password confirmation transactions. */
  async requireConfirmedAdmission(account: KitContext['account'], trx: Trx) {
    if (!account.active) throw new E_ACCOUNT_KIT_UNVERIFIED_EMAIL()
    const decision = await this.requireAdmissionDecision(account.id, trx)
    if (!decision.admitted) throw new admissionErrors.E_ADMISSION_REQUIRED(decision)
  }

  /**
   * Runs `run` in the Account Kit's transaction after it has verified the session, its credential
   * revision and its registry row under the account lock; a concurrent revocation or credential
   * change waits for the commit or is observed first. Product access additionally requires a
   * confirmed address and admission, read in the same transaction. `run` must stay database-only:
   * SQLite may retry it.
   */
  async withActor<T>(
    signIn: RequestSignIn,
    run: (context: ActorTransactionContext) => Promise<T>,
    options: { limited?: boolean } = {}
  ): Promise<T> {
    const input = await signIn.session.current()
    // The view-as context the Masquerade package admitted for this request, or `undefined` on a route
    // that does not use the effective guard. The package admits once per request, and this reads it
    // before the product transaction opens.
    const effective = signIn.effective
    if (!effective.authenticationAttempted) await effective.authenticate()
    const masqueradeContext = effective.context
    return accountKit.authentication.withCurrent(input, async (kitContext) => {
      const { account, signInId, trx } = kitContext
      if (signInId === undefined) throw new E_ACCOUNT_KIT_INVALID_SESSION()
      if (!options.limited) {
        await this.requireConfirmedAdmission(account, trx)
      }
      const row = await User.query({ client: trx })
        .where('id', String(account.id))
        .select('display_name')
        .first()
      const actor: CurrentActor = {
        userId: String(account.id),
        sessionId: signInId,
        email: account.email,
        displayName: row?.displayName ?? null,
        emailVerified: account.active,
        masqueradeContext,
      }
      if (masqueradeContext && masqueradeContext.actorId !== actor.userId) {
        throw new masqueradeErrors.E_MASQUERADE_CONTEXT_CHANGED()
      }
      return run({ trx, actor, kitContext })
    })
  }

  /**
   * The caller's verified sign-in for request-wide checks, or null when the request carries none or
   * it is no longer valid. Route handlers still authorize through `withActor`.
   */
  async getSignedInSession(signIn: RequestSignIn) {
    const request = signIn.session.forRequest()
    if (request.strategy !== 'session' || !request.previousHandle?.()) return null
    try {
      return await this.withActor(signIn, async ({ actor }) => actor, { limited: true })
    } catch (error) {
      if (error instanceof E_ACCOUNT_KIT_INVALID_SESSION) return null
      throw error
    }
  }
}
