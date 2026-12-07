import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { TeamService } from '#services/membership/team_service'
import { showTeamValidator } from '#validators/team'

/** Returns one page of company members, open invitations and admission requests in one read. */
@inject()
export default class TeamController {
  #team: TeamService

  constructor(team: TeamService) {
    this.#team = team
  }

  async show({ signIn, request, serialize }: HttpContext) {
    const { params, ...query } = await request.validateUsing(showTeamValidator)
    return serialize(await this.#team.read(signIn, params.companyId, query))
  }
}
