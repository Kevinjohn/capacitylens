import { AsyncLocalStorage } from 'node:async_hooks'

interface CapturedInvitationLink {
  url: string | null
}

const storage = new AsyncLocalStorage<CapturedInvitationLink>()

/**
 * Runs one invitation issuance or rotation inside a request-scoped capture slot so Account Kit's
 * `invitationProvision` callback can hand the single-use acceptance URL back to the caller when
 * SMTP mail delivery is not configured.
 */
export async function captureInvitationLink<T>(
  run: () => Promise<T>
): Promise<{ result: T; inviteUrl: string | null }> {
  const box: CapturedInvitationLink = { url: null }
  const result = await storage.run(box, run)
  return { result, inviteUrl: box.url }
}

/** Records the invitation acceptance URL for the active capture context, if one is running. */
export function recordCapturedInvitationLink(url: string): boolean {
  const box = storage.getStore()
  if (!box) return false
  box.url = url
  return true
}
