import { inject } from '@adonisjs/core'
import type {
  AccountUser,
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

  /**
   * Whether the person holds the authorization to see admission requests: an admitted Owner or
   * Admin of the named company, or of any active company when no company is specified.
   */
  async canDecideAdmission(userId: string, trx?: Trx, companyId?: string) {
    if (!(await this.isAdmitted(userId, trx))) return false
    if (companyId) {
      const role = await this.#authorization.getActiveCompanyRole(userId, companyId, trx)
      return Boolean(role && access.can(role, 'invitations:manage'))
    }
    const manageable = await this.#authorization.listManageableCompanyIds(
      userId,
      'invitations:manage',
      trx
    )
    return manageable.length > 0
  }

  /**
   * Owners and Admins decide admission, never for someone their role cannot administer and never
   * across companies the actor does not manage.
   */
  readonly admissionAuthorize: AdmissionAuthorizeCallbacks = {
    decide: async (actor, userId, context) => {
      const trx = context?.trx
      const actorId = String(actor.id)
      const subjectId = String(userId)
      const manageable = await this.#authorization.listManageableCompanyIds(
        actorId,
        'invitations:manage',
        trx
      )
      if (manageable.length === 0) return false
      const subjectMemberships = await access.memberships.listForUser(subjectId, trx)
      if (subjectMemberships.length === 0) return true
      const isSelf = actorId === subjectId
      for (const membership of subjectMemberships) {
        const companyId = String(membership.scopeId)
        if (!manageable.includes(companyId)) continue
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
    // The Kit checks the decider's own admission; listing, which discloses addresses, needs the same.
    list: async (actor, context) => this.canDecideAdmission(String(actor.id), context?.trx),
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
