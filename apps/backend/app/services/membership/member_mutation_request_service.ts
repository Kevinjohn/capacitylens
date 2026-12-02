import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { Role } from '@capacitylens/shared/domain/access'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService, type RequestSignIn } from '#services/auth/current_actor_service'
import { AccountOperationService } from '#services/account_operation_service'

/**
 * One member operation: its company, operation name, the validated account-operation headers
 * that identify it, its recorded payload and its work.
 */
export interface SemanticMutationInput<T> {
  companyId: string
  operation: string
  headers: { 'x-account-operation-id'?: string; 'idempotency-key'?: string }
  payload: unknown
  work: (trx: TransactionClientContract, actor: { actorId: string; role: Role }) => Promise<T>
}

/** Member operations run as account operations under live management permission. */
@inject()
export class MemberMutationRequestService {
  #authorization: AuthorizationService
  #currentActor: CurrentActorService
  #accountOperations: AccountOperationService

  constructor(
    authorization: AuthorizationService,
    currentActor: CurrentActorService,
    accountOperations: AccountOperationService
  ) {
    this.#authorization = authorization
    this.#currentActor = currentActor
    this.#accountOperations = accountOperations
  }

  /** Runs a member operation as an account operation under live management permission. */
  async run<T>(signIn: RequestSignIn, input: SemanticMutationInput<T>) {
    const { companyId, operation, headers, payload, work } = input
    const command = this.#accountOperations.resolveAccountOperation(
      headers['x-account-operation-id'],
      headers['idempotency-key']
    )
    return this.#currentActor.withActor(signIn, async ({ actor: currentActor, trx }) => {
      let actor: Awaited<ReturnType<AuthorizationService['assertCompanyPermission']>>
      return this.#accountOperations.runAccountOperation(trx, {
        name: operation,
        authorizeAccess: async () => {
          actor = await this.#authorization.assertCompanyPermission(companyId, 'members:manage', {
            actor: currentActor,
            trx,
          })
        },
        // Every member operation returns only its own inputs and counts, which `members:manage` covers.
        replayVisibility: 'covered-by-access',
        work: () => work(trx, actor),
        actorId: currentActor.userId,
        scopeId: companyId,
        payload,
        requestIdentity: command,
      })
    })
  }
}
