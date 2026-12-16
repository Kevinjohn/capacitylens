import { MemberMutationRequestService } from '#services/membership/member_mutation_request_service'
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { MemberResourceLinkService } from '#services/member_resources/member_resource_link_service'
import { clearLinkValidator, setLinkValidator } from '#validators/member_resource'

/** Scoped member/person association. */
@inject()
export default class MemberResourceLinkController {
  #memberMutationRequests: MemberMutationRequestService
  #links: MemberResourceLinkService

  constructor(
    links: MemberResourceLinkService,
    memberMutationRequests: MemberMutationRequestService
  ) {
    this.#memberMutationRequests = memberMutationRequests
    this.#links = links
  }

  async update({ signIn, request, serialize }: HttpContext) {
    const { params, headers, ...body } = await request.validateUsing(setLinkValidator)
    const { companyId, userId } = params
    const result = await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'set-member-resource-link',
      headers,
      payload: { userId, ...body },
      work: async (trx, { actorId }) => {
        const link = await this.#links.set(trx, {
          companyId,
          userId,
          resourceId: body.resourceId,
          expectedRevision: body.expectedRevision,
          actorId,
        })
        return { resourceId: link.resourceId, revision: link.revision }
      },
    })
    return serialize(result)
  }

  async destroy({ signIn, request, response }: HttpContext) {
    const { params, headers, ...body } = await request.validateUsing(clearLinkValidator)
    const { companyId, userId } = params
    await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'clear-member-resource-link',
      headers,
      payload: { userId, ...body },
      work: async (trx, { actorId }) => {
        await this.#links.clear(trx, {
          companyId,
          userId,
          expectedRevision: body.expectedRevision,
          actorId,
        })
        return { ok: true }
      },
    })
    return response.noContent()
  }
}
