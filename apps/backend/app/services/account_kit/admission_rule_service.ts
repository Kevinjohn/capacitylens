import { inject } from '@adonisjs/core'
import type {
  AccountUser,
  CredentialChangeContext,
  Trx,
} from '@kevinjohn/adonisjs-account-kit/types'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import type { AdmissionAuthorizeCallbacks } from '@kevinjohn/adonisjs-account-admission/types'
import type { Role } from '@capacitylens/shared/account/types'
import access from '#config/access_control'
import { AuthorizationService } from '#services/auth/authorization_service'
import { AuditService } from '#services/audit_service'
import { InstallationCompanyService } from '#services/installation_company_service'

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
  #installationCompany: InstallationCompanyService

  constructor(
    authorization: AuthorizationService,
    audit: AuditService,
    installationCompany: InstallationCompanyService
  ) {
    this.#authorization = authorization
    this.#audit = audit
    this.#installationCompany = installationCompany
  }

  // Reuses the Kit callback's transaction when it supplies one, so the read sees its uncommitted state.
  async #getCompanyRole(userId: string, trx: Trx | undefined): Promise<Role | null> {
    const companyId = await this.#installationCompany.getInstallationCompanyId(trx)
    return companyId ? this.#authorization.getActiveCompanyRole(userId, companyId, trx) : null
  }

  isInvitableRole(value: unknown): value is InvitableRole {
    return INVITABLE_ROLES.includes(value as InvitableRole)
  }

  /** Admission is read through the supplied transaction so a callback never opens a second one. */
  async isAdmitted(userId: string, trx?: Trx) {
    return admission.isAdmitted(userId, trx)
  }

  /**
   * Whether the person holds the authorization to see and decide admission: an admitted Owner or
   * Admin. The decision route checks it before the account lookup, so a refused caller cannot tell
   * which account ids exist.
   */
  async canDecideAdmission(userId: string, trx?: Trx) {
    const role = await this.#getCompanyRole(userId, trx)
    return Boolean(
      role && access.can(role, 'invitations:manage') && (await this.isAdmitted(userId, trx))
    )
  }

  /** Owners and Admins decide admission, never for someone their role cannot administer. */
  readonly admissionAuthorize: AdmissionAuthorizeCallbacks = {
    decide: async (actor, subject, context) => {
      const trx = context?.trx
      const actorRole = await this.#getCompanyRole(String(actor.id), trx)
      if (!actorRole || !access.can(actorRole, 'invitations:manage')) return false
      const subjectRole = await this.#getCompanyRole(String(subject.id), trx)
      const isSelf = String(actor.id) === String(subject.id)
      return (
        !subjectRole || access.canManage({ actorRole, targetRole: subjectRole, isSelf }).allowed
      )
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
