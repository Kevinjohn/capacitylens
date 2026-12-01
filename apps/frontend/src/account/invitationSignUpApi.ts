import type { Route } from '@capacitylens/backend/registry'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { requestApi } from '@/api/queryClient'

/** The name and password an invitee chooses; the invitation fixes the address. */
export type InvitationSignUpBody = Omit<Route.Body<'api.invitation_acceptances.store'>, 'token'>

/** What an invitation link shows before sign-up. */
export type InvitationPreview = Route.Response<'api.invitation_links.show'>['data']

/**
 * The preview of one invitation link. `invalid` is a not-found or rejected token; `unavailable` is
 * any other failure or an off-spec answer, which may pass on retry.
 */
export type InvitationPreviewResult =
  { kind: 'ok'; preview: InvitationPreview } | { kind: 'invalid' } | { kind: 'unavailable' }

/**
 * The answer to one invitation sign-up. `uncertain` is a server failure after which the account
 * may exist; `refused` carries the server's message when it sent one.
 */
export type InvitationSignUpResult =
  | { kind: 'signed-up' }
  | { kind: 'uncertain' }
  | { kind: 'invalid-token' }
  | { kind: 'email-in-use' }
  | { kind: 'refused'; message: string | undefined }

function parsePreview(body: unknown): InvitationPreview | null {
  if (!isRecord(body) || typeof body.email !== 'string') return null
  return {
    email: body.email,
    companyId: typeof body.companyId === 'string' ? body.companyId : null,
    companyName: typeof body.companyName === 'string' ? body.companyName : null,
    role: typeof body.role === 'string' ? body.role : null,
  }
}

/**
 * Reads what an invitation link offers.
 *
 * @throws The fetch failure when the server cannot be reached.
 */
export async function readInvitationPreview(token: string): Promise<InvitationPreviewResult> {
  const result = await requestApi('api.invitation_links.show', { body: { token } })
  if (result.ok) {
    // An off-spec body is reported as unavailable.
    const preview = isRecord(result.data) ? parsePreview(result.data.data) : null
    return preview ? { kind: 'ok', preview } : { kind: 'unavailable' }
  }
  const { status } = result.failure
  return status === 400 || status === 404 || status === 422
    ? { kind: 'invalid' }
    : { kind: 'unavailable' }
}

/**
 * Creates the invited identity with the invitation's fixed address.
 *
 * @throws The fetch failure when the answer was lost; the account may exist.
 */
export async function signUpWithInvitation(
  token: string,
  body: InvitationSignUpBody
): Promise<InvitationSignUpResult> {
  const result = await requestApi('api.invitation_acceptances.store', { body: { ...body, token } })
  if (result.ok) return { kind: 'signed-up' }
  const { status, code, message } = result.failure
  if (status >= 500) return { kind: 'uncertain' }
  if (code === 'E_INVALID_TOKEN') return { kind: 'invalid-token' }
  if (code === 'E_EMAIL_IN_USE') return { kind: 'email-in-use' }
  return { kind: 'refused', message }
}
