import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TLSSocket, createSecureContext } from 'node:tls'
import { setTimeout as delay } from 'node:timers/promises'

// The E2E servers send account mail to this local SMTP sink, which writes each message to a file
// the fixtures read. The product's mailer requires STARTTLS with a trusted certificate, so the sink
// offers STARTTLS with a throwaway certificate for 127.0.0.1 that the server trusts through
// NODE_EXTRA_CA_CERTS. It accepts any credentials and keeps nothing but the files.

const messageFile = /^message-(\d+)\.json$/

/** The sequence number of a captured message file, or 0 for anything else. */
function messageNumber(name) {
  const match = messageFile.exec(name)
  return match ? Number(match[1]) : 0
}

/** Escapes regex metacharacters so `value` matches literally inside a pattern. */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A self-signed certificate for 127.0.0.1; the private key never touches the mailbox. */
function createCertificate() {
  const scratch = mkdtempSync(join(tmpdir(), 'capacitylens-e2e-mail-'))
  try {
    const key = join(scratch, 'key.pem')
    const cert = join(scratch, 'cert.pem')
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'ec',
        '-pkeyopt',
        'ec_paramgen_curve:prime256v1',
        '-nodes',
        '-days',
        '2',
        '-keyout',
        key,
        '-out',
        cert,
        '-subj',
        '/CN=127.0.0.1',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
      ],
      { stdio: 'ignore' }
    )
    return { key: readFileSync(key), cert: readFileSync(cert) }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

/**
 * Starts the SMTP sink on an ephemeral 127.0.0.1 port. `directory` is emptied, then receives
 * `ca.pem` (the certificate the sending server must trust) and one `message-<n>.json` per
 * message, holding its envelope recipients and raw content.
 */
export async function startMailSink(directory) {
  rmSync(directory, { recursive: true, force: true })
  mkdirSync(directory, { recursive: true })
  const { key, cert } = createCertificate()
  const caPath = join(directory, 'ca.pem')
  writeFileSync(caPath, cert)
  const secureContext = createSecureContext({ key, cert })
  const sockets = new Set()
  let received = 0

  function store(recipients, lines) {
    received += 1
    const name = `message-${String(received).padStart(6, '0')}.json`
    const message = Buffer.from(lines.join('\r\n'), 'latin1').toString('utf8')
    // Written whole, then renamed, so a reader never sees half a message.
    writeFileSync(join(directory, `${name}.partial`), JSON.stringify({ recipients, message }))
    renameSync(join(directory, `${name}.partial`), join(directory, name))
  }

  const server = createServer((plain) => {
    sockets.add(plain)
    plain.on('close', () => sockets.delete(plain))
    plain.on('error', () => plain.destroy())
    let stream = plain
    let buffer = ''
    let recipients = []
    let content = null

    function reply(text) {
      stream.write(`${text}\r\n`)
    }

    function handle(line) {
      if (content) {
        if (line === '.') {
          store(recipients, content)
          content = null
          recipients = []
          reply('250 2.0.0 Captured')
        } else content.push(line.startsWith('..') ? line.slice(1) : line)
        return
      }
      const command = line.slice(0, 4).toUpperCase()
      if (command === 'EHLO') {
        const secured = stream !== plain
        reply(`250-127.0.0.1${secured ? '' : '\r\n250-STARTTLS'}\r\n250-8BITMIME\r\n250 AUTH PLAIN`)
      } else if (command === 'HELO') reply('250 127.0.0.1')
      else if (line.toUpperCase() === 'STARTTLS') {
        reply('220 2.0.0 Ready to start TLS')
        plain.removeAllListeners('data')
        buffer = ''
        stream = new TLSSocket(plain, { isServer: true, secureContext })
        stream.on('error', () => plain.destroy())
        stream.on('data', receive)
      } else if (command === 'AUTH') reply('235 2.7.0 Accepted')
      else if (command === 'MAIL') {
        recipients = []
        reply('250 2.1.0 OK')
      } else if (command === 'RCPT') {
        const address = /^RCPT TO:\s*<([^>]*)>/i.exec(line)?.[1]
        if (address) recipients.push(address.toLowerCase())
        reply(address ? '250 2.1.5 OK' : '501 5.1.3 Bad recipient')
      } else if (command === 'DATA') {
        content = []
        reply('354 End data with <CR><LF>.<CR><LF>')
      } else if (command === 'RSET') {
        recipients = []
        reply('250 2.0.0 OK')
      } else if (command === 'QUIT') stream.end('221 2.0.0 Bye\r\n')
      else reply('250 2.0.0 OK')
    }

    function receive(chunk) {
      buffer += chunk.toString('latin1')
      let end
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        handle(line)
      }
    }

    plain.on('data', receive)
    reply('220 127.0.0.1 CapacityLens E2E mail sink')
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return {
    port: server.address().port,
    caPath,
    /** Stops listening and drops open connections. */
    close() {
      for (const socket of sockets) socket.destroy()
      server.close()
    },
  }
}

/** Undoes quoted-printable soft line breaks and escapes, which can split a long link. */
function decodeQuotedPrintable(text) {
  return text
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
}

/**
 * The highest captured message sequence number in `directory`, or 0 when empty. Pass to
 * `waitForMailedLink`'s `after` option before triggering another mail to the same recipient.
 */
export function mailboxCursor(directory) {
  let highest = 0
  for (const name of readdirSync(directory)) {
    const sequence = messageNumber(name)
    if (sequence > highest) highest = sequence
  }
  return highest
}

/** The `/<destination>#token=…` link in the newest captured message to `recipient` after `after`, if any. */
function findMailedLink(directory, recipient, destination, after = 0) {
  const address = recipient.toLowerCase()
  const names = readdirSync(directory)
    .filter((name) => messageNumber(name) > after)
    .sort()
    .reverse()
  const pattern = new RegExp(`https?://[^\\s"'<>]+/${escapeRegExp(destination)}#token=[^\\s"'<>]+`)
  for (const name of names) {
    const { recipients, message } = JSON.parse(readFileSync(join(directory, name), 'utf8'))
    if (!recipients.includes(address)) continue
    const link = pattern.exec(decodeQuotedPrintable(message))?.[0]
    if (link) return link.replaceAll('&amp;', '&')
  }
  return undefined
}

/**
 * Waits for a captured message to `recipient` that carries a `/<destination>#token=…` link, and returns
 * the newest such link. Pass `after` (from `mailboxCursor`) to ignore earlier messages.
 * @throws When none arrives within `timeout` milliseconds, or when `signal` aborts.
 */
export async function waitForMailedLink(
  directory,
  recipient,
  destination,
  { timeout = 10_000, signal, after = 0 } = {}
) {
  const deadline = Date.now() + timeout
  for (;;) {
    signal?.throwIfAborted()
    const link = findMailedLink(directory, recipient, destination, after)
    if (link) return link
    if (Date.now() >= deadline)
      throw new Error(`No /${destination} link was mailed to ${recipient} within ${timeout} ms.`)
    await delay(50, undefined, signal ? { signal } : undefined)
  }
}

/** The token a mailed action link carries in its `#token=` fragment. */
export function mailedLinkToken(link) {
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get('token')
  if (!token) throw new Error('The mailed link carries no token.')
  return token
}
