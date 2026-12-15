import { inject } from '@adonisjs/core'
import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { AuthorizationService } from '#services/auth/authorization_service'
import IdentityAuthorizationException from '#exceptions/identity_authorization_exception'
import {
  showGettingStartedValidator,
  updateGettingStartedValidator,
} from '#validators/getting_started'
import { updateProductOrientationValidator } from '#validators/product_orientation'
import { GettingStartedService } from '#services/getting_started_service'

/** Getting-started checklist and per-member product orientation dismissal. */
@inject()
export default class GettingStartedController {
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

  async show({ signIn, request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(showGettingStartedValidator)
    const { companyId } = params
    return serialize(
      await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
        await this.#authorization.assertCompanyPermission(companyId, 'planning:read', {
          actor,
          trx,
        })
        return {
          dismissed: await this.#gettingStarted.isGettingStartedDismissed(trx, companyId),
          steps: await this.#gettingStarted.readGettingStartedSteps(trx, companyId),
        }
      })
    )
  }

  async update({ signIn, request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(updateGettingStartedValidator)
    const { companyId } = params
    const now = new Date().toISOString()
    await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      const { role } = await this.#authorization.assertCompanyPermission(
        companyId,
        'planning:write',
        { actor, trx }
      )
      if (!isOwnerOrAdmin(role)) {
        throw new IdentityAuthorizationException()
      }
      await this.#gettingStarted.dismissGettingStarted(trx, companyId, now)
    })
    return serialize({ dismissed: true })
  }

  /** Persists a member's dismissal of the product orientation banner for one company. */
  async updateOrientation({ signIn, request, serialize }: HttpContext) {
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
