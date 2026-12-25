import { inject } from '@adonisjs/core'
import NotFoundException from '#exceptions/not_found_exception'
import Company from '#models/company'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService, type RequestSignIn } from '#services/auth/current_actor_service'
import {
  type MemberDirectory,
  MemberDirectoryService,
} from '#services/membership/member_directory_service'

/** The combined Team & access read for an Owner or Admin. */
export type TeamRead = MemberDirectory

/** Reads the member directory for the Team & access view. */
@inject()
export class TeamService {
  #currentActor: CurrentActorService
  #authorization: AuthorizationService
  #memberDirectory: MemberDirectoryService

  constructor(
    currentActor: CurrentActorService,
    authorization: AuthorizationService,
    memberDirectory: MemberDirectoryService
  ) {
    this.#currentActor = currentActor
    this.#authorization = authorization
    this.#memberDirectory = memberDirectory
  }

  /**
   * Authorizes the caller for member and invitation management on the requested company and
   * reads its member directory. Members, open invitations and admission requests are listed a page
   * at a time by their own lists.
   */
  async read(signIn: RequestSignIn, companyId: string): Promise<TeamRead> {
    return this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      const authorized = await this.#authorization.assertCompanyPermission(
        companyId,
        'members:manage',
        { actor, trx }
      )
      await this.#authorization.assertCompanyPermission(companyId, 'invitations:manage', {
        actor,
        trx,
      })
      const company = await Company.query({ client: trx })
        .where('id', companyId)
        .select('id')
        .first()
      if (!company) {
        throw new NotFoundException('Company not found.')
      }
      return this.#memberDirectory.read(trx, { companyId, actor: authorized })
    })
  }
}
