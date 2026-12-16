import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { MemberDirectoryService } from '#services/membership/member_directory_service'
import { MemberMutationService } from '#services/membership/member_mutation_service'
import { MemberMutationRequestService } from '#services/membership/member_mutation_request_service'
import MemberTransformer from '#transformers/member_transformer'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { changeRoleValidator, listMembersValidator } from '#validators/member'

/** Lists company members and applies member operations under live management permission. */
@inject()
export default class MembersController {
  #currentActor: CurrentActorService
  #memberDirectory: MemberDirectoryService
  #memberMutations: MemberMutationService
  #memberMutationRequests: MemberMutationRequestService

  constructor(
    currentActor: CurrentActorService,
    memberDirectory: MemberDirectoryService,
    memberMutations: MemberMutationService,
    memberMutationRequests: MemberMutationRequestService
  ) {
    this.#currentActor = currentActor
    this.#memberDirectory = memberDirectory
    this.#memberMutations = memberMutations
    this.#memberMutationRequests = memberMutationRequests
  }

  async index({ signIn, request, serialize }: HttpContext) {
    const { params, ...query } = await request.validateUsing(listMembersValidator)
    const page = await this.#currentActor.withActor(signIn, (context) =>
      this.#memberDirectory.listManaged(context, params.companyId, query, {
        baseUrl: request.url(),
      })
    )
    return serialize(MemberTransformer.paginate(page.entries, page.meta))
  }

  async update({ signIn, request, serialize }: HttpContext) {
    const { role, params, headers } = await request.validateUsing(changeRoleValidator)
    const { companyId, userId } = params
    const result = await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'change-member-role',
      headers,
      payload: { userId, role },
      work: (trx, actor) =>
        this.#memberMutations.changeRole(trx, { companyId, actorId: actor.actorId, userId, role }),
    })
    return serialize(result)
  }
}
