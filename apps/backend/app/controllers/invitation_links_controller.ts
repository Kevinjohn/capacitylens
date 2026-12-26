import { createHash } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import UnknownInvitationLinkException from '#exceptions/unknown_invitation_link_exception'
import Company from '#models/company'
import { InstallationCompanyService } from '#services/installation_company_service'
import { showInvitationLinkValidator } from '#validators/invitation'

/** What an invitation link offers. */
@inject()
export default class InvitationLinksController {
  #installationCompany: InstallationCompanyService

  constructor(installationCompany: InstallationCompanyService) {
    this.#installationCompany = installationCompany
  }

  /** What the link offers, without spending it. */
  async show({ request, serialize }: HttpContext) {
    const { token } = await request.validateUsing(showInvitationLinkValidator, {
      data: request.body(),
    })
    const invitation = await accountKit.invitations.inspect({ token })
    if (!invitation) throw new UnknownInvitationLinkException()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    const stored = await db
      .from('account_invitations')
      .where('token_hash', tokenHash)
      .select('scope')
      .first()
    const storedScope =
      stored && typeof stored.scope === 'string' && stored.scope.length > 0 ? stored.scope : null
    const scope = storedScope ?? (await this.#installationCompany.getSoleCompanyId())
    let companyId: string | null = null
    let companyName: string | null = null
    if (scope) {
      const company = await Company.query().where('id', scope).select('id', 'name').first()
      if (!company) throw new UnknownInvitationLinkException()
      companyId = String(company.id)
      companyName = company.name
    }
    const hasCompany = companyId !== null || !(await this.#installationCompany.hasNoCompany())
    return serialize({
      companyId,
      companyName,
      // Before the first company exists the role is only bootstrap metadata; setup grants Owner.
      role: hasCompany ? invitation.role : null,
      email: invitation.email,
    })
  }
}
