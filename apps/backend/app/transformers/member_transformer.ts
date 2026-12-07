import { BaseTransformer } from '@adonisjs/core/transformers'
import type { MemberDirectoryEntry } from '#services/membership/member_directory_service'

/** The wire shape of one member in a page of the member list. */
export default class MemberTransformer extends BaseTransformer<MemberDirectoryEntry> {
  toObject() {
    return this.pick(this.resource, [
      'userId',
      'role',
      'status',
      'manage',
      'mayMasquerade',
      'createdAt',
      'name',
      'email',
      'signInConfirmed',
      'isSelf',
      'ownershipCandidate',
      'needsApproval',
      'resourceLink',
    ])
  }
}
