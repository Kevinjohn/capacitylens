import { matchPath } from 'react-router-dom'

/** Public authentication route that can take precedence over the sign-in screen. */
export type PublicAuthEntry = 'password-reset' | 'invitation' | 'email-verification' | null

/** Route patterns for token-based public authentication entries. */
export const PUBLIC_AUTH_ENTRY_PATHS = {
  passwordReset: '/reset-password/:token',
  invitation: '/invitation',
  emailVerification: '/verify-email/:token',
} as const

/** Classify the only routes allowed to render before authentication using the same patterns and
 * matching semantics as the router. Malformed or nested URLs remain behind the normal sign-in wall. */
export function resolvePublicAuthEntry(pathname: string): PublicAuthEntry {
  if (matchPath(PUBLIC_AUTH_ENTRY_PATHS.passwordReset, pathname)) return 'password-reset'
  if (matchPath(PUBLIC_AUTH_ENTRY_PATHS.invitation, pathname)) return 'invitation'
  if (matchPath(PUBLIC_AUTH_ENTRY_PATHS.emailVerification, pathname)) return 'email-verification'
  return null
}

/** Takes the emailed invitation proof out of the current history entry when the link opens. */
export function takeInvitationLink(): { token: string | undefined } | undefined {
  const { pathname, hash, search } = window.location
  if (!hash || resolvePublicAuthEntry(pathname) !== 'invitation') return undefined
  window.history.replaceState(window.history.state, '', pathname + search)
  return { token: new URLSearchParams(hash.slice(1)).get('token') ?? undefined }
}
