import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  clearInvitationToken,
  readInvitationToken,
  resolvePublicAuthEntry,
  takeInvitationLink,
} from './authEntryRoute'

export interface InvitationLinkState {
  token: string | undefined
  /** Increments on each fragment replacement so callers remount even for the same token. */
  revision: number
}

/**
 * Strips any replacement invitation fragment while the auth boot gate is checking or failed and
 * neither invitation screen is mounted, so the bearer never lingers in the address bar.
 */
export function usePendingInvitationFragment(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return
    takeInvitationLink()
    const onHashChange = () => {
      takeInvitationLink()
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [active])
}

/**
 * Tracks the active invitation proof on `/invitation`, draining any fragment that arrived before
 * mount and synchronously replacing state on `hashchange` so stale views unmount immediately.
 */
export function useInvitationLink(): InvitationLinkState {
  const [invitation, setInvitation] = useState<InvitationLinkState>(() => ({
    token: readInvitationToken(),
    revision: 0,
  }))
  useLayoutEffect(() => {
    const syncPendingLink = (link: NonNullable<ReturnType<typeof takeInvitationLink>>) => {
      setInvitation((current) =>
        current.token === link.token
          ? current
          : { token: link.token, revision: current.revision + 1 }
      )
    }
    const pendingLink = takeInvitationLink()
    if (pendingLink) syncPendingLink(pendingLink)

    const onHashChange = () => {
      const link = takeInvitationLink()
      if (!link) return
      // Dismiss the previous view before any of its pending requests can act on the new link.
      flushSync(() => {
        setInvitation(({ revision }) => ({ token: link.token, revision: revision + 1 }))
      })
    }
    window.addEventListener('hashchange', onHashChange)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      if (resolvePublicAuthEntry(window.location.pathname) !== 'invitation') {
        clearInvitationToken()
      }
    }
  }, [])
  return invitation
}
