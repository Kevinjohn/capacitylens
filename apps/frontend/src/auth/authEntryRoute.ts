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

// The last invitation proof taken from the address bar, kept in memory only so a signed-in person
// who signs out to accept it reloads the same link.
let takenInvitationToken: string | undefined

/** Takes the emailed invitation proof out of the current history entry when the link opens. */
export function takeInvitationLink(): { token: string | undefined } | undefined {
  const { pathname, hash, search } = window.location
  if (!hash || resolvePublicAuthEntry(pathname) !== 'invitation') return undefined
  window.history.replaceState(window.history.state, '', pathname + search)
  takenInvitationToken = new URLSearchParams(hash.slice(1)).get('token') ?? undefined
  return { token: takenInvitationToken }
}

/** The invitation proof this page opened with: the one still in the address bar, or the taken one. */
export function readInvitationToken(): string | undefined {
  const { pathname, hash } = window.location
  if (resolvePublicAuthEntry(pathname) !== 'invitation') return undefined
  return hash
    ? (new URLSearchParams(hash.slice(1)).get('token') ?? undefined)
    : takenInvitationToken
}

/** Puts the invitation proof back in the address bar, so a reload opens the same invitation. */
export function restoreInvitationLink(token: string) {
  const { pathname, search } = window.location
  const fragment = new URLSearchParams({ token }).toString()
  window.history.replaceState(window.history.state, '', `${pathname}${search}#${fragment}`)
}
