import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import access from '#config/access_control'
import ConflictException from '#exceptions/conflict_exception'
import { AuthorizationService } from '#services/auth/authorization_service'
import AccountMemberResource from '#models/account_member_resource'
import { rowAttributes } from '#services/models/row_attributes'
import { parseAffectedRows } from '#services/models/affected_rows'
import { AuditService } from '#services/audit_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import Resource from '#models/resource'

type Trx = TransactionClientContract

/** Links a company member to the scheduled person who represents them. */
@inject()
export class MemberResourceLinkService {
  #authorization: AuthorizationService
  #audit: AuditService
  #planningRevisions: PlanningRevisionService

  constructor(
    authorization: AuthorizationService,
    audit: AuditService,
    planningRevisions: PlanningRevisionService
  ) {
    this.#authorization = authorization
    this.#audit = audit
    this.#planningRevisions = planningRevisions
  }

  async #getCurrentLink(trx: Trx, companyId: string, userId: string) {
    return AccountMemberResource.forScope(companyId, { client: trx })
      .where('userId', userId)
      .first()
  }

  async #getResource(trx: Trx, companyId: string, resourceId: string) {
    return Resource.forScope(companyId, { client: trx }).where('id', resourceId).first()
  }

  /** Checks the scheduled person is still available to link. */
  async #assertAvailablePerson(trx: Trx, companyId: string, resourceId: string) {
    const row = await this.#getResource(trx, companyId, resourceId)
    if (row?.kind !== 'person' || row.archivedAt) {
      throw new ConflictException('The selected scheduled person is no longer available.')
    }
  }

  async #assertEligibleMember(trx: Trx, companyId: string, userId: string) {
    if (!(await this.#authorization.getActiveMembership(userId, companyId, trx))) {
      throw new ConflictException('Only an active company member can be linked.')
    }
  }

  /** Applies a CAS member/person association within the caller's product transaction. */
  async set(
    trx: Trx,
    input: {
      companyId: string
      userId: string
      resourceId: string
      expectedRevision: string | null
      actorId: string
    }
  ): Promise<{ resourceId: string; revision: string; changed: boolean }> {
    const { companyId, userId, resourceId, expectedRevision, actorId } = input
    await this.#assertEligibleMember(trx, companyId, userId)
    await this.#assertAvailablePerson(trx, companyId, resourceId)
    const current = await this.#getCurrentLink(trx, companyId, userId)
    if ((current?.revision ?? null) !== expectedRevision) {
      throw new ConflictException('The member resource link changed. Refresh and retry.')
    }
    if (current && current.resourceId !== resourceId) {
      const previous = await this.#getResource(trx, companyId, current.resourceId)
      if (previous?.kind !== 'person' || previous.archivedAt) {
        throw new ConflictException(
          'The current scheduled person is unavailable; unlink it before changing the link.'
        )
      }
    }
    const occupied = await AccountMemberResource.forScope(companyId, { client: trx })
      .where('resourceId', resourceId)
      .first()
    if (occupied && occupied.userId !== userId) {
      throw new ConflictException('That scheduled person is already linked to another member.')
    }
    if (current?.resourceId === resourceId) {
      return { resourceId, revision: current.revision, changed: false }
    }
    const revision = crypto.randomUUID()
    // Bulk updates skip column preparation, so generate the stored UTC timestamp here.
    const now = new Date().toISOString()
    if (current) {
      const changed = await AccountMemberResource.forScope(companyId, { client: trx })
        .where({ userId, revision: expectedRevision })
        .update({ resourceId, revision, updatedAt: now })
      if (parseAffectedRows(changed) !== 1) {
        throw new ConflictException('The member resource link changed. Refresh and retry.')
      }
    } else {
      await AccountMemberResource.create(
        rowAttributes(AccountMemberResource, {
          id: crypto.randomUUID(),
          companyId,
          userId,
          resourceId,
          revision,
          createdAt: now,
          updatedAt: now,
        }),
        { client: trx }
      )
    }
    await this.#planningRevisions.advancePlanningRevision(trx, companyId)
    await this.#audit.writeAudit(
      trx,
      {
        companyId,
        actorId,
        action: 'member-resource.linked',
        entity: 'membership',
        entityId: userId,
        fields: ['resourceLink'],
      },
      now
    )
    return { resourceId, revision, changed: true }
  }

  /** Clears a member/person association only at the expected revision. */
  async clear(
    trx: Trx,
    input: { companyId: string; userId: string; expectedRevision: string; actorId: string }
  ) {
    const { companyId, userId, expectedRevision, actorId } = input
    const member = await access.memberships.find(companyId, userId, trx)
    if (!member) throw new ConflictException('The company member no longer exists.')
    const changed = await AccountMemberResource.forScope(companyId, { client: trx })
      .where({ userId, revision: expectedRevision })
      .delete()
    if (parseAffectedRows(changed) !== 1) {
      throw new ConflictException('The member resource link changed. Refresh and retry.')
    }
    await this.#planningRevisions.advancePlanningRevision(trx, companyId)
    await this.#audit.writeAudit(trx, {
      companyId,
      actorId,
      action: 'member-resource.unlinked',
      entity: 'membership',
      entityId: userId,
      fields: ['resourceLink'],
    })
  }
}
