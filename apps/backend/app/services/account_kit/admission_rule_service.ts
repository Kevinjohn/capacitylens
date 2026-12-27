import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type {
  AccountUser,
  AuthorizationContext,
  CredentialChangeContext,
  Trx,
} from '@kevinjohn/adonisjs-account-kit/types'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import type { AdmissionAuthorizeCallbacks } from '@kevinjohn/adonisjs-account-admission/types'
import { isRole } from '@capacitylens/shared/account/types'
import access from '#config/access_control'
import { AuthorizationService } from '#services/auth/authorization_service'
import { AuditService } from '#services/audit_service'

/** Roles an invitation may carry; ownership moves only through company setup or transfer. */
export const INVITABLE_ROLES = ['viewer', 'editor', 'admin'] as const
export type InvitableRole = (typeof INVITABLE_ROLES)[number]

/**
 * The product's admission and invitation rules, and the credential audit, for the Account Kit.
 * The callbacks provider resolves this service when a callback runs.
 */
@inject()
export class AdmissionRuleService {
  #authorization: AuthorizationService
  #audit: AuditService

  constructor(authorization: AuthorizationService, audit: AuditService) {
    this.#authorization = authorization
    this.#audit = audit
  }

  isInvitableRole(value: unknown): value is InvitableRole {
    return INVITABLE_ROLES.includes(value as InvitableRole)
  }

  /** Admission is read through the supplied transaction so a callback never opens a second one. */
  async isAdmitted(userId: string, trx?: Trx) {
    return admission.isAdmitted(userId, trx)
  }

  /** The companies whose admission the actor may decide: the one in scope, or all they manage. */
  async #listDecidableCompanyIds(actorId: string, context?: AuthorizationContext) {
    const manageable = await this.#authorization.listManageableCompanyIds(
      actorId,
      'invitations:manage',
      context?.trx
    )
    return context?.scope ? manageable.filter((id) => id === context.scope) : manageable
  }

  /** The companies each person belongs to, active or suspended. */
  async listCompanyIdsByUser(userIds: string[], client: Pick<Trx, 'from'>) {
    const rows = await client
      .from(access.config.membershipsTable)
      .whereIn('user_id', userIds)
      .select('user_id', 'scope_id')
    return Map.groupBy(
      rows.map((row) => ({ userId: String(row.user_id), companyId: String(row.scope_id) })),
      (row) => row.userId
    )
  }

  /**
   * Owners and Admins decide admission, never for someone their role cannot administer and never
   * across companies the actor does not manage. Account Admission runs these inside the
   * transaction that acts on the answer, with the named company as `context.scope`.
   */
  readonly admissionAuthorize: Required<AdmissionAuthorizeCallbacks> = {
    decide: async (actor, userId, context) => {
      const trx = context?.trx
      const actorId = String(actor.id)
      const subjectId = String(userId)
      const decidable = await this.#listDecidableCompanyIds(actorId, context)
      if (decidable.length === 0) return false
      const subjectMemberships = await access.memberships.listForUser(subjectId, trx)
      if (subjectMemberships.length === 0) return true
      const isSelf = actorId === subjectId
      for (const membership of subjectMemberships) {
        const companyId = String(membership.scopeId)
        if (!decidable.includes(companyId)) continue
        const actorRole = await this.#authorization.getActiveCompanyRole(actorId, companyId, trx)
        if (!actorRole || !access.can(actorRole, 'invitations:manage')) continue
        if (
          !isRole(membership.role) ||
          access.decideManagement({ actorRole, targetRole: membership.role, isSelf }).allowed
        ) {
          return true
        }
      }
      return false
    },
    list: async (actor, context) => {
      const decidable = await this.#listDecidableCompanyIds(String(actor.id), context)
      return decidable.length > 0
    },
    // Open sign-ups belong to no company and are listed to every one.
    filterList: async (actor, records, context) => {
      const decidable = await this.#listDecidableCompanyIds(String(actor.id), context)
      const companies = await this.listCompanyIdsByUser(
        records.map((record) => String(record.userId)),
        context?.trx ?? db
      )
      return records.filter((record) => {
        const joined = companies.get(String(record.userId))
        return !joined || joined.some(({ companyId }) => decidable.includes(companyId))
      })
    },
  }

  /**
   * Records a credential change against every company the identity belongs to. Sign-out
   * everywhere is ended only by an Owner or Admin, whose `member.sessions.revoke` entry records
   * who acted, so it is not recorded again here as the member's own change.
   */
  async onCredentialsChangedTransaction(
    user: AccountUser,
    context: CredentialChangeContext,
    trx: Trx
  ) {
    if (context.operation === 'sign_out_everywhere') return
    for (const membership of await access.memberships.listForUser(String(user.id), trx)) {
      await this.#audit.writeAudit(trx, {
        companyId: String(membership.scopeId),
        actorId: String(user.id),
        action: 'identity.credentials_changed',
        entity: 'user',
        entityId: String(user.id),
        fields: [context.operation],
      })
    }
  }
}
