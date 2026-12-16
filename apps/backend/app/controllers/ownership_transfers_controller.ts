import { inject } from '@adonisjs/core'
import { OwnershipTransferService } from '#services/membership/ownership_transfer_service'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { transferOwnershipValidator } from '#validators/ownership'
import { AccountOperationService } from '#services/account_operation_service'
import { OwnershipTransferNotificationService } from '#services/membership/ownership_transfer_notification_service'

/** Transfers company ownership to another member. */
@inject()
export default class OwnershipTransfersController {
  #currentActor: CurrentActorService
  #ownershipTransfers: OwnershipTransferService
  #accountOperations: AccountOperationService
  #notifications: OwnershipTransferNotificationService

  constructor(
    ownershipTransfers: OwnershipTransferService,
    currentActor: CurrentActorService,
    accountOperations: AccountOperationService,
    notifications: OwnershipTransferNotificationService
  ) {
    this.#ownershipTransfers = ownershipTransfers
    this.#currentActor = currentActor
    this.#accountOperations = accountOperations
    this.#notifications = notifications
  }

  async store({ signIn, request, serialize, logger }: HttpContext) {
    const body = await request.validateUsing(transferOwnershipValidator)
    const command = this.#accountOperations.resolveAccountOperation(
      body.headers['x-account-operation-id'],
      body.headers['idempotency-key']
    )
    const { companyId } = body.params
    const { toUserId } = body
    const confirmationId = body.confirmationId ?? ''
    const { receipt, notification } = await this.#currentActor.withActor(
      signIn,
      ({ actor, trx, kitContext }) =>
        this.#ownershipTransfers.transfer({
          trx,
          actor,
          kitContext,
          companyId,
          toUserId,
          confirmationId,
          command,
        })
    )
    // After commit: mail is never sent from inside the transaction, and never on a replay.
    if (notification) await this.#notifications.notifyTransfer(notification, logger)
    return serialize(receipt)
  }
}
