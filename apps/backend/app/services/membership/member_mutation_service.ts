import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { MembershipStatus, Role } from '@capacitylens/shared/account/types'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import access from '#config/access_control'
import { AuthorizationService } from '#services/auth/authorization_service'
import { AuditService } from '#services/audit_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import OwnerTransferRequiredException from '#exceptions/owner_transfer_required_exception'
import ForbiddenException from '#exceptions/forbidden_exception'
import NotFoundException from '#exceptions/not_found_exception'

/** Role, status and sign-in changes to a company member. */
@inject()
export class MemberMutationService {
  #authorization: AuthorizationService
  #audit: AuditService
  #planningRevisions: PlanningRevisionService
  #planningEvents: PlanningEventsService

  constructor(
    authorization: AuthorizationService,
    audit: AuditService,
    planningRevisions: PlanningRevisionService,
    planningEvents: PlanningEventsService
  ) {
    this.#authorization = authorization
    this.#audit = audit
    this.#planningRevisions = planningRevisions
    this.#planningEvents = planningEvents
  }

  async #requireTargetMember(trx: TransactionClientContract, companyId: string, userId: string) {
    const member = await access.memberships.find(companyId, userId, trx)
    if (!member) throw new NotFoundException('Not a member of this company.')
    this.#authorization.requireStoredRole(member)
    return member
  }

  /**
   * Access Control answers a change to yourself or to the Owner 409; the product refuses both 403,
   * as it refuses every other change the actor may not make.
   */
  #refuseSelfOrOwner(input: { actorId: string; userId: string }, member: { role: string }) {
    if (input.userId === input.actorId || member.role === 'owner') throw new ForbiddenException()
  }

  /**
   * Ends every sign-in of the member and, once the transaction commits, their planning streams in
   * every company.
   */
  async #endSignIns(trx: TransactionClientContract, userId: string) {
    const revoked = await accountKit.authentication.sessions.revokeAllForUser({ userId, trx })
    trx.once('commit', () => this.#planningEvents.closeForUser(userId))
    return revoked
  }

  /** Changes an active non-Owner role of another member; the package refuses higher-rank targets. */
  async changeRole(
    trx: TransactionClientContract,
    input: { companyId: string; actorId: string; userId: string; role: Role }
  ) {
    const member = await this.#requireTargetMember(trx, input.companyId, input.userId)
    // The package would change a suspended member's role; CapacityLens changes active members only.
    if (member.status !== 'active') throw new ForbiddenException()
    if (input.role === 'owner') {
      throw new OwnerTransferRequiredException()
    }
    this.#refuseSelfOrOwner(input, member)
    await access.memberships.changeRole({
      actor: { id: input.actorId },
      scopeId: input.companyId,
      userId: input.userId,
      role: input.role,
      trx,
    })
    if (member.role !== input.role) {
      await this.#planningRevisions.advancePlanningRevision(trx, input.companyId)
      await this.#audit.writeAudit(trx, {
        companyId: input.companyId,
        actorId: input.actorId,
        action: 'member.role_changed',
        entity: 'membership',
        entityId: input.userId,
        fields: ['role'],
      })
    }
    return { userId: input.userId, role: input.role }
  }

  /**
   * Suspends or restores another non-Owner member; the package refuses higher-rank targets.
   * Suspending also ends every sign-in of the member in the same transaction, so access stops at
   * once. Sign-ins belong to the whole account, so suspending an active member needs authority over
   * them in every company they belong to. Restoring leaves sessions alone.
   */
  async changeStatus(
    trx: TransactionClientContract,
    input: { companyId: string; actorId: string; userId: string; status: MembershipStatus }
  ) {
    const member = await this.#requireTargetMember(trx, input.companyId, input.userId)
    this.#refuseSelfOrOwner(input, member)
    const isSuspending = input.status === 'suspended' && member.status !== 'suspended'
    if (isSuspending) {
      await access.memberships.assertCanAdministerIdentity({
        actorId: input.actorId,
        targetId: input.userId,
        trx,
      })
    }
    await access.memberships.setStatus({
      actor: { id: input.actorId },
      scopeId: input.companyId,
      userId: input.userId,
      status: input.status,
      trx,
    })
    if (member.status !== input.status) {
      if (isSuspending) await this.#endSignIns(trx, input.userId)
      await this.#planningRevisions.advancePlanningRevision(trx, input.companyId)
      await this.#audit.writeAudit(trx, {
        companyId: input.companyId,
        actorId: input.actorId,
        action: 'member.status_changed',
        entity: 'membership',
        entityId: input.userId,
        fields: ['status'],
      })
    }
    return { userId: input.userId, status: input.status }
  }

  /**
   * Ends every sign-in of another member the actor may manage in every company the member belongs
   * to, in the caller's transaction: the Account Kit revokes them under the target's account lock
   * and the audit entry commits with it.
   */
  async revokeSessions(
    trx: TransactionClientContract,
    input: { companyId: string; actorId: string; actorRole: Role; userId: string }
  ) {
    const member = await this.#requireTargetMember(trx, input.companyId, input.userId)
    const decision = access.decideManagement({
      actorRole: input.actorRole,
      targetRole: member.role,
      isSelf: input.userId === input.actorId,
    })
    if (!decision.allowed) throw new ForbiddenException()
    await access.memberships.assertCanAdministerIdentity({
      actorId: input.actorId,
      targetId: input.userId,
      trx,
    })
    const { revokedCount } = await this.#endSignIns(trx, input.userId)
    await this.#audit.writeAudit(trx, {
      companyId: input.companyId,
      actorId: input.actorId,
      action: 'member.sessions.revoke',
      entity: 'member',
      entityId: input.userId,
      fields: ['sessions'],
    })
    return { userId: input.userId, revokedCount }
  }
}
