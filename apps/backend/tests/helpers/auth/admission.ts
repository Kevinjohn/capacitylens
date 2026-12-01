import type { ApiClient, ApiRequest, ApiResponse } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import { withInvitationEvidence } from '@kevinjohn/adonisjs-account-admission'
import User from '#models/user'
import { signedInAs, createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import { createIdentity } from '#tests/helpers/identities'

export const companyId = 'a-studio'
export const owner = 'bruce.wayne@wayne.example'
export const person = 'clark.kent@wayne.example'
export const password = 'admission-password-2026'
/** The decisions an Owner or Admin sends in the admission decision's body. */
export const decisions = ['approve', 'reject', 'revoke'] as const

/** Requests from `actor`, who signs in afresh with `loginAs` on every request. */
export const as = (actor: User) => ({
  get: (request: ApiRequest): Promise<ApiResponse> => signedInAs(request, actor).send(),
  post: (request: ApiRequest, body: object = {}): Promise<ApiResponse> =>
    signedInAs(request, actor).json(body).send(),
})

export const planning = (client: ApiClient, actor: User) =>
  as(actor).get(client.visit('api.planning.show', { companyId }))

export async function company() {
  const ownerId = await createIdentity(owner, { name: 'Bruce Wayne' })
  await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
  return User.findOrFail(ownerId)
}

/**
 * A confirmed identity with invitation evidence for `role`, waiting for approval: what an accepted
 * invitation leaves when its inviter cannot approve, such as one whose own approval was revoked.
 */
export async function invitedIdentity(role: string) {
  const userId = await createIdentity(person, { password, admitted: false })
  const invitation = { id: null, email: person, role, inviterId: null, scope: null }
  await db.transaction((trx) =>
    withInvitationEvidence()({ id: userId } as never, invitation as never, trx)
  )
  return userId
}
