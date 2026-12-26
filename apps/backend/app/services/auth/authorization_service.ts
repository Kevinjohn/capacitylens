import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { errors as accessControlErrors } from '@kevinjohn/adonisjs-access-control'
import type { Membership } from '@kevinjohn/adonisjs-access-control/types'
import { isRole, type Role } from '@capacitylens/shared/account/types'
import { canMasqueradeAs, type PermissionKey } from '@capacitylens/shared/domain/access'
import access from '#config/access_control'
import type { ActorTransactionContext } from '#services/auth/current_actor_service'
import IdentityAuthorizationException from '#exceptions/identity_authorization_exception'

/** A transaction, or none where a caller has none; reads then use the default connection. */
type Reader = TransactionClientContract | undefined

/** Company membership standing and permission checks, read through the caller's transaction. */
export class AuthorizationService {
  /** Returns the membership's role, or throws when storage holds a role outside the product vocabulary. */
  requireStoredRole(membership: Membership): Role {
    if (!isRole(membership.role)) {
      throw new IdentityAuthorizationException('Invalid membership role.')
    }
    return membership.role
  }

  /** Returns the user's active membership in the company, or null; reads through the caller's transaction. */
  async getActiveMembership(userId: string, companyId: string, trx: Reader) {
    const membership = await access.memberships.find(companyId, userId, trx)
    return membership?.status === 'active' ? membership : null
  }

  /** Resolves active company standing for ordinary data and member rules. */
  async getActiveCompanyRole(userId: string, companyId: string, trx: Reader): Promise<Role | null> {
    const membership = await this.getActiveMembership(userId, companyId, trx)
    return membership ? this.requireStoredRole(membership) : null
  }

  /**
   * The target's role when the actor may view as them in this company, otherwise null: both hold an
   * active membership there, the actor may masquerade and the target does not rank above the actor.
   */
  async getMasqueradeTargetRole(
    { actorId, targetId }: { actorId: string; targetId: string },
    companyId: string,
    trx: Reader
  ): Promise<Role | null> {
    const actorRole = await this.getActiveCompanyRole(actorId, companyId, trx)
    const targetRole = await this.getActiveCompanyRole(targetId, companyId, trx)
    return actorRole && targetRole && canMasqueradeAs(actorRole, targetRole) ? targetRole : null
  }

  /** Authorizes one company permission from live membership inside the actor's verified transaction. */
  async assertCompanyPermission(
    companyId: string,
    key: PermissionKey,
    { actor, trx }: Pick<ActorTransactionContext, 'actor' | 'trx'>
  ): Promise<{ actorId: string; role: Role }> {
    try {
      const membership = await access.memberships.authorize({
        scopeId: companyId,
        userId: actor.userId,
        permission: key,
        trx,
      })
      return { actorId: actor.userId, role: this.requireStoredRole(membership) }
    } catch (error) {
      if (error instanceof accessControlErrors.E_ACCESS_CONTROL_FORBIDDEN) {
        throw new IdentityAuthorizationException()
      }
      throw error
    }
  }

  /** Lists the user's active company ids in ascending order, reading through the caller's transaction. */
  async listActiveCompanyIds(userId: string, trx: Reader): Promise<string[]> {
    const memberships = await access.memberships.listForUser(userId, trx)
    return memberships
      .filter((membership) => membership.status === 'active')
      .map((membership) => String(membership.scopeId))
      .sort()
  }

  /** Whether the user holds an active Owner membership in at least one company. */
  async isOwnerOfAnyCompany(userId: string, trx: Reader): Promise<boolean> {
    const memberships = await access.memberships.listForUser(userId, trx)
    return memberships.some(
      (membership) => membership.status === 'active' && membership.role === 'owner'
    )
  }

  /** Active company ids where the user holds the given permission, in ascending order. */
  async listManageableCompanyIds(
    userId: string,
    permission: PermissionKey,
    trx: Reader
  ): Promise<string[]> {
    const memberships = await access.memberships.listForUser(userId, trx)
    return memberships
      .filter(
        (membership) =>
          membership.status === 'active' &&
          isRole(membership.role) &&
          access.can(membership.role, permission)
      )
      .map((membership) => String(membership.scopeId))
      .sort()
  }
}
