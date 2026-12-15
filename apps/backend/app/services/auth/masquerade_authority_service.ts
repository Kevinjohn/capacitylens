import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { accountKitAuthority } from '@kevinjohn/adonisjs-masquerade/account-kit'
import type { MasqueradePermissions } from '@kevinjohn/adonisjs-masquerade/types'
import { managedGuard } from '#services/auth/managed_guard'
import { sessionUsers } from '#config/auth'
import { AuthorizationService } from '#services/auth/authorization_service'
import { canMasqueradeAs } from '@capacitylens/shared/domain/access'
import type User from '#models/user'

/** The package checks Account Kit credentials and current memberships on every admission. */
export const nativeAdapter = accountKitAuthority<User>({
  namespace: 'capacitylens',
  incarnation: 'id',
  provider: sessionUsers,
  kit: () => accountKit,
  managedGuard,
})

function requestedCompanyId(request?: HttpContext): string | null {
  if (!request) return null
  const value = request.params.companyId
  return typeof value === 'string' && value ? value : null
}

/** The product's Masquerade permissions: who may view whom, and in which company. */
@inject()
export class MasqueradeAuthorityService {
  #authorization: AuthorizationService

  constructor(authorization: AuthorizationService) {
    this.#authorization = authorization
  }

  /**
   * Whether the actor may view the target in the request's company, or in any company the actor
   * belongs to when the request names none: the actor holds `masquerade:use` there and the target is an
   * active member who does not rank above the actor.
   */
  async #sharesMasqueradeCompany(actorId: string, targetId: string, request?: HttpContext) {
    if (!(await admission.isAdmitted(actorId))) return false
    const requested = requestedCompanyId(request)
    const companies = requested
      ? [requested]
      : await this.#authorization.listActiveCompanyIds(actorId, undefined)
    for (const companyId of companies) {
      const actorRole = await this.#authorization.getActiveCompanyRole(
        actorId,
        companyId,
        undefined
      )
      const targetRole = await this.#authorization.getActiveCompanyRole(
        targetId,
        companyId,
        undefined
      )
      if (actorRole && targetRole && canMasqueradeAs(actorRole, targetRole)) return true
    }
    return false
  }

  /**
   * The permissions the Masquerade package asks on every admission and request; `config/masquerade.ts`
   * hands them to it. Edit access is never granted, so `canEdit` is absent.
   */
  readonly masqueradePermissions: Required<
    Pick<MasqueradePermissions<User, HttpContext>, 'canMasquerade' | 'canUseRequest'>
  > = {
    canMasquerade: async ({ actor, target, request }) =>
      actor.id !== target.id && (await this.#sharesMasqueradeCompany(actor.id, target.id, request)),
    canUseRequest: ({ actor, target, request }) =>
      this.#sharesMasqueradeCompany(actor.id, target.id, request),
  }
}
