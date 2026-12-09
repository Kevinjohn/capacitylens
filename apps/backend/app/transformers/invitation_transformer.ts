import { BaseTransformer } from '@adonisjs/core/transformers'
import type { InvitationView } from '#services/admission/invitation_service'

/** The wire shape of one open invitation in a page of the invitation list. */
export default class InvitationTransformer extends BaseTransformer<InvitationView> {
  toObject() {
    return this.pick(this.resource, ['id', 'role', 'preauthEmail', 'expiresAt', 'createdAt'])
  }
}
