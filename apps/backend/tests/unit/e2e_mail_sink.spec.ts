import { test } from '@japa/runner'
import { SMTPTransport } from '@adonisjs/mail/transports/smtp'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  mailboxCursor,
  mailedLinkToken,
  startMailSink,
  waitForMailedLink,
} from '@capacitylens/tooling/e2eMailbox'

// The browser fixtures confirm open sign-up through this sink, so it must accept mail sent with
// the transport settings in `config/mail.ts`: STARTTLS required, a verified certificate and login.
test.group('E2E mail sink', () => {
  test('captures mail sent over required STARTTLS and returns its confirmation link', async ({
    assert,
  }) => {
    const directory = await mkdtemp(join(tmpdir(), 'capacitylens-mail-sink-'))
    const sink = await startMailSink(directory)
    const transport = new SMTPTransport({
      host: '127.0.0.1',
      port: sink.port,
      secure: false,
      requireTLS: true,
      auth: { type: 'login', user: 'e2e', pass: 'e2e-captured-mail' },
      tls: { rejectUnauthorized: true, ca: await readFile(sink.caPath) },
      connectionTimeout: 2000,
      greetingTimeout: 2000,
      socketTimeout: 2000,
    })
    // Longer than a quoted-printable line, so the encoded link is split across lines.
    const token = 'Kal-El_Fortress'.repeat(8)
    const link = `http://localhost:8887/verify-email#token=${token}`
    try {
      await transport.send({
        from: 'e2e@capacitylens.dev',
        to: [{ address: 'Clark.Kent@wayne.example', name: 'Clark Kent' }],
        subject: 'CapacityLens: Confirm your email address',
        text: `Use the link below to confirm your email address.\n\n${link}\n`,
        html: `<p><a href="${link}">Confirm email address</a></p>`,
      })
      const mailed = await waitForMailedLink(
        directory,
        'clark.kent@wayne.example',
        'verify-email',
        { timeout: 2000 }
      )
      assert.equal(mailed, link)
      assert.equal(mailedLinkToken(mailed), token)
      await assert.rejects(
        () =>
          waitForMailedLink(directory, 'bruce.wayne@wayne.example', 'verify-email', {
            timeout: 100,
          }),
        /No \/verify-email link was mailed to bruce.wayne@wayne.example/
      )
      // Regex metacharacters in `destination` match literally rather than acting as wildcards.
      await assert.rejects(
        () =>
          waitForMailedLink(directory, 'clark.kent@wayne.example', 'verify.email', {
            timeout: 100,
          }),
        /No \/verify\.email link was mailed to clark.kent@wayne.example/
      )
      // Passing `after` from `mailboxCursor` skips earlier messages to the same recipient.
      const cursor = mailboxCursor(directory)
      await assert.rejects(
        () =>
          waitForMailedLink(directory, 'clark.kent@wayne.example', 'verify-email', {
            timeout: 100,
            after: cursor,
          }),
        /No \/verify-email link was mailed to clark.kent@wayne.example/
      )
      const secondLink = 'http://localhost:8887/verify-email#token=second-token'
      await transport.send({
        from: 'e2e@capacitylens.dev',
        to: [{ address: 'Clark.Kent@wayne.example', name: 'Clark Kent' }],
        subject: 'CapacityLens: Confirm your email address',
        text: `Second link:\n\n${secondLink}\n`,
      })
      assert.equal(
        await waitForMailedLink(directory, 'clark.kent@wayne.example', 'verify-email', {
          timeout: 2000,
          after: cursor,
        }),
        secondLink
      )
    } finally {
      await transport.close()
      sink.close()
      await rm(directory, { recursive: true, force: true })
    }
  }).timeout(15000)
})
