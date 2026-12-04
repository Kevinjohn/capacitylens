import { readHttpError } from '@capacitylens/shared/api/httpErrors'
import type { HttpErrorReading } from '@capacitylens/shared/api/httpErrors'
import type { RequestArgs, ResponseOf } from '@tuyau/core/types'
import type { registry, Route } from '@capacitylens/backend/registry'
import { requestApi } from '@/api/queryClient'
import { UnreadableResponseError } from '@/api/productHttpError'
import type { ApiFailure } from '@/api/productHttpError'
import type { ProductRoutes } from '@/api/queryClient'

export interface AuthApiError extends HttpErrorReading {
  status: number
}

export interface AuthApiResult<T> {
  data: T | null
  error: AuthApiError | null
}

type PasswordCredentials = RequestArgs<(typeof registry.routes)['api.session.store']>['body']

type PasswordChangeInput = Route.Body<'api.password.update'>

function toAuthError({ status, message, body }: ApiFailure): AuthApiError {
  const entry = readHttpError(body, '')
  return { ...entry, message: message ?? `Authentication request failed (${status}).`, status }
}

type AuthRoute = Extract<
  keyof ProductRoutes,
  | 'api.session.store'
  | 'api.new_account.store'
  | 'api.session.show'
  | 'api.session.destroy'
  | 'api.password_confirmations.store'
  | 'api.password_reset_requests.store'
  | 'api.password_resets.show'
  | 'api.password_resets.update'
  | 'api.password.update'
  | 'api.account.update'
  | 'api.account.destroy'
  | 'api.email_verification_requests.store'
  | 'api.email_verifications.show'
  | 'api.email_verifications.update'
  | 'api.admission.show'
  | 'api.admission_requests.store'
  | 'api.memberships.store'
>

async function request<Name extends AuthRoute>(
  name: Name,
  args: RequestArgs<ProductRoutes[Name]>
): Promise<AuthApiResult<ResponseOf<ProductRoutes[Name]>['data']>> {
  const result = await requestApi(name, args).catch((error: unknown) => {
    // A success without a readable body carries no data.
    if (error instanceof UnreadableResponseError) return null
    throw error
  })
  if (result === null) return { data: null, error: null }
  if (!result.ok) return { data: null, error: toAuthError(result.failure) }
  // A success without an envelope, such as a 204, carries no data.
  return {
    data: (result.data as ResponseOf<ProductRoutes[Name]> | null)?.data ?? null,
    error: null,
  }
}

const send = <Name extends AuthRoute>(name: Name, body: Route.Body<Name>) =>
  // Every auth route takes no path parameters, so the body is its whole request; the route's own
  // verb (POST, PUT, PATCH or DELETE) comes from the generated registry.
  request(name, { body } as unknown as RequestArgs<ProductRoutes[Name]>)

/** Typed browser client for the product's session, credential, confirmation and admission endpoints. */
export const authApi = {
  signIn: {
    email: (input: PasswordCredentials) => request('api.session.store', { body: input }),
  },
  signOut: () => send('api.session.destroy', {}),
  /** Open sign-up: creates an unconfirmed account and emails the link where the password is chosen. */
  signUp: (input: Route.Body<'api.new_account.store'>) => send('api.new_account.store', input),
  requestPasswordReset: (email: string) => send('api.password_reset_requests.store', { email }),
  inspectPasswordReset: (token: string) => send('api.password_resets.show', { token }),
  resetPassword: (input: Route.Body<'api.password_resets.update'>) =>
    send('api.password_resets.update', input),
  /** Ends every sign-in, this one included, once the password changes. */
  changePassword: (input: PasswordChangeInput) => send('api.password.update', input),
  /** Updates the signed-in identity's display name. */
  updateAccount: (input: Route.Body<'api.account.update'>) => send('api.account.update', input),
  /** Deletes the signed-in identity after re-entering its password; the server ends the sign-in. */
  deleteAccount: (input: Route.Body<'api.account.destroy'>) => send('api.account.destroy', input),
  sendEmailVerification: () => send('api.email_verification_requests.store', {}),
  inspectEmailVerification: (token: string) => send('api.email_verifications.show', { token }),
  /** Confirms the address and sets the password the person chose. */
  completeEmailVerification: (input: Route.Body<'api.email_verifications.update'>) =>
    send('api.email_verifications.update', input),
  admissionStatus: () => request('api.admission.show', {}),
  requestAdmission: () => send('api.admission_requests.store', {}),
  /** Creates the admitted identity's company membership; never restores suspended access. */
  completeMembership: () => send('api.memberships.store', {}),
}
