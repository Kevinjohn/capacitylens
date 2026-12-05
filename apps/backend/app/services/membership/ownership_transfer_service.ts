import { inject } from '@adonisjs/core'
import type { OwnershipTransferReceipt } from '@capacitylens/shared/account/types'
import { canReceiveOwnership } from '@capacitylens/shared/domain/access'
import { AuthorizationService } from '#services/auth/authorization_service'
import IdentityAuthorizationException from '#exceptions/identity_authorization_exception'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
import type { ActorTransactionContext } from '#services/auth/current_actor_service'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import passwordConfirmations from '@kevinjohn/adonisjs-confirm-action-with-password/services/main'
import access from '#config/access_control'
import { AuditService } from '#services/audit_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import {
  AccountOperationService,
  type AccountOperationIdentity,
} from '#services/account_operation_service'
import TargetIneligibleException from '#exceptions/target_ineligible_exception'
import NotFoundException from '#exceptions/not_found_exception'
import IdempotencyConflictException from '#exceptions/idempotency_conflict_exception'
import Company from '#models/company'
import User from '#models/user'
import type { OwnershipTransferParties } from '#services/membership/ownership_transfer_notification_service'

/** One ownership transfer in the caller's transaction, by its verified actor. */
export interface OwnershipTransferInput extends ActorTransactionContext {
  companyId: string
  toUserId: string
  confirmationId: string
  command: AccountOperationIdentity
}

/** A transfer's receipt and, only when this request executed it, whom to notify after commit. */
export interface OwnershipTransferOutcome {
  receipt: OwnershipTransferReceipt
  notification: OwnershipTransferParties | null
}

/** Ownership transfer between a company's Owner and one of its Admins. */
@inject()
export class OwnershipTransferService {
  #authorization: AuthorizationService
  #passwordConfirmationRules: PasswordConfirmationService
  #audit: AuditService
  #planningRevisions: PlanningRevisionService
  #accountOperations: AccountOperationService

  constructor(
    authorization: AuthorizationService,
    passwordConfirmationRules: PasswordConfirmationService,
    audit: AuditService,
    planningRevisions: PlanningRevisionService,
    accountOperations: AccountOperationService
  ) {
    this.#authorization = authorization
    this.#passwordConfirmationRules = passwordConfirmationRules
    this.#audit = audit
    this.#planningRevisions = planningRevisions
    this.#accountOperations = accountOperations
  }

  /**
   * Exchanges Owner and Admin inside one product transaction, with exact semantic replay. The
   * notification is read only by a fresh execution, so a replayed receipt notifies nobody again.
   */
  async transfer({
    trx,
    actor,
    kitContext,
    companyId,
    toUserId,
    confirmationId,
    command,
  }: OwnershipTransferInput): Promise<OwnershipTransferOutcome> {
    let currentRole: Awaited<ReturnType<AuthorizationService['getActiveCompanyRole']>>
    let notification: OwnershipTransferParties | null = null
    const completed = await this.#accountOperations.runAccountOperation(trx, {
      name: 'transfer-ownership',
      authorizeAccess: async () => {
        this.#passwordConfirmationRules.refuseWhileViewing(actor)
        // A membership proves its company exists, so an unknown company is refused like any other
        // company the caller does not belong to.
        currentRole = await this.#authorization.getActiveCompanyRole(actor.userId, companyId, trx)
        if (!currentRole) throw new IdentityAuthorizationException()
      },
      authorizeReplay: (_context, receipt) => {
        // A receipt for another actor or target reuses this operation id for a different transfer.
        if (receipt.fromUserId !== actor.userId || receipt.toUserId !== toUserId) {
          throw new IdempotencyConflictException()
        }
      },
      // The controller supplies a string; eligibility checks must precede the empty-confirmation refusal.
      parseAuthorization: (raw) => raw as string,
      authorizeExecute: async (_context, authorization) => {
        if (!currentRole || !access.can(currentRole, 'ownership:transfer')) {
          throw new IdentityAuthorizationException()
        }
        if (actor.userId === toUserId) {
          throw new TargetIneligibleException('Choose another Admin.')
        }
        const target = await access.memberships.find(companyId, toUserId, trx)
        if (!target) throw new NotFoundException('Member not found.')
        // The package accepts any active member; CapacityLens hands ownership to an Admin only.
        if (!canReceiveOwnership(target.role, target.status)) {
          throw new TargetIneligibleException('Target is no longer an active Admin.')
        }
        // A revoked Admin keeps the membership but is refused on every admitted route, so as Owner
        // they could not act and the former Owner could not re-approve them.
        if (!(await admission.isAdmitted(toUserId, trx))) {
          throw new TargetIneligibleException("Target's access is not approved.")
        }
        // The package checks only the actor and nominee, so a second stored Owner would survive it.
        const owners = await trx
          .from(access.config.membershipsTable)
          .where({ scope_id: companyId, role: 'owner', status: 'active' })
          .count('* as count')
          .first()
        if (Number(owners?.count) !== 1) throw new Error('Company Owner invariant failed.')
        await passwordConfirmations.consume(kitContext, {
          confirmationId: authorization,
          operation: 'transfer-ownership',
          scope: companyId,
          intent: { toUserId },
        })
      },
      work: async () => {
        await access.memberships.transferOwnership({
          actor: { id: actor.userId },
          scopeId: companyId,
          toUserId,
          trx,
        })
        await this.#planningRevisions.advancePlanningRevision(trx, companyId)
        await this.#audit.writeAudit(trx, {
          companyId,
          actorId: actor.userId,
          action: 'ownership.transferred',
          entity: 'membership',
          entityId: toUserId,
          fields: ['owner'],
        })
        notification = await this.#readNotification(trx, companyId, actor.userId, toUserId)
        return { fromUserId: actor.userId, toUserId }
      },
      actorId: actor.userId,
      scopeId: companyId,
      payload: { toUserId },
      requestIdentity: command,
      authorization: confirmationId,
    })
    return { receipt: completed, notification }
  }

  async #readNotification(
    trx: OwnershipTransferInput['trx'],
    companyId: string,
    fromUserId: string,
    toUserId: string
  ): Promise<OwnershipTransferParties> {
    const company = await Company.query({ client: trx }).where('id', companyId).firstOrFail()
    const users = await User.query({ client: trx })
      .whereIn('id', [fromUserId, toUserId])
      .select('id', 'email', 'display_name')
    const person = (id: string) => {
      const user = users.find((row) => row.id === id)
      return { email: user?.email ?? null, name: user?.displayName ?? null }
    }
    return { companyName: company.name, fromUser: person(fromUserId), toUser: person(toUserId) }
  }
}
