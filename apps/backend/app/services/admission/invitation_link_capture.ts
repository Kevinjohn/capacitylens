import { AsyncLocalStorage } from 'node:async_hooks'

interface CapturedInvitationLink {
  url: string | null
}

/**
 * Hands Account Kit's single-use acceptance URL back to the request that issued or rotated the
 * invitation, when SMTP mail delivery is not configured. One instance serves the application: the
 * callbacks provider binds it as a singleton, so the Kit callback and the request share its slot.
 */
export class InvitationLinkCapture {
  #storage = new AsyncLocalStorage<CapturedInvitationLink>()

  /** Runs one invitation issuance or rotation inside its own request-scoped capture slot. */
  async capture<T>(run: () => Promise<T>): Promise<{ result: T; inviteUrl: string | null }> {
    const box: CapturedInvitationLink = { url: null }
    const result = await this.#storage.run(box, run)
    return { result, inviteUrl: box.url }
  }

  /** Records the acceptance URL in the running capture slot; false when none is running. */
  record(url: string): boolean {
    const box = this.#storage.getStore()
    if (!box) return false
    box.url = url
    return true
  }
}
