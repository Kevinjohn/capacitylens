/** A running E2E SMTP sink. */
export interface MailSink {
  /** The 127.0.0.1 port the sink listens on. */
  port: number
  /** The certificate the sending server must trust, for `NODE_EXTRA_CA_CERTS`. */
  caPath: string
  /** Stops listening and drops open connections. */
  close(): void
}

/**
 * Starts the SMTP sink on an ephemeral 127.0.0.1 port. `directory` is emptied, then receives
 * `ca.pem` and one `message-<n>.json` per message.
 */
export function startMailSink(directory: string): Promise<MailSink>

/**
 * Waits for a captured message to `recipient` that carries a `/<destination>/…` link, and returns
 * the newest such link.
 * @throws When none arrives within `timeout` milliseconds, or when `signal` aborts.
 */
export function waitForMailedLink(
  directory: string,
  recipient: string,
  destination: string,
  options?: { timeout?: number; signal?: AbortSignal }
): Promise<string>

/** The token a mailed action link carries as its last path segment. */
export function mailedLinkToken(link: string): string
