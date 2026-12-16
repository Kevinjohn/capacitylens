import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { AuthorizationService } from '#services/auth/authorization_service'
import { updateProductOrientationValidator } from '#validators/product_orientation'
import { GettingStartedService } from '#services/getting_started_service'

/** Persists a member's dismissal of the product orientation banner for one company. */
@inject()
export default class ProductOrientationController {
  #currentActor: CurrentActorService
  #authorization: AuthorizationService
  #gettingStarted: GettingStartedService

  constructor(
    currentActor: CurrentActorService,
    authorization: AuthorizationService,
    gettingStarted: GettingStartedService
  ) {
    this.#currentActor = currentActor
    this.#authorization = authorization
    this.#gettingStarted = gettingStarted
  }

  async update({ signIn, request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(updateProductOrientationValidator)
    const { companyId } = params
    const now = new Date().toISOString()
    await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      await this.#authorization.assertCompanyPermission(companyId, 'planning:read', {
        actor,
        trx,
      })
      await this.#gettingStarted.dismissOrientation(trx, companyId, actor.userId, now)
    })
    return serialize({ dismissed: true })
  }
}
