import { test } from '@japa/runner'
import mail from '@adonisjs/mail/services/main'
import env from '#start/env'
import { captureMail, releaseMailCapture } from '#tests/helpers/identities'

test.group('Mail capture', () => {
  test('the suite release restores a capture its test never disposed', ({ assert }) => {
    const host = env.get('CAPACITYLENS_MAIL_HOST')
    const capture = captureMail()
    assert.equal(env.get('CAPACITYLENS_MAIL_HOST'), 'mail.wayne.example')
    releaseMailCapture()
    assert.equal(env.get('CAPACITYLENS_MAIL_HOST'), host ?? '')
    assert.notStrictEqual(mail.use(), capture.mailer)
    // A late dispose, after a newer capture started, leaves the newer capture in place.
    using later = captureMail()
    capture[Symbol.dispose]()
    assert.equal(env.get('CAPACITYLENS_MAIL_HOST'), 'mail.wayne.example')
    assert.strictEqual(mail.use(), later.mailer)
  })

  test('a test that leaves its capture undisposed, as a timed-out test does', ({ assert }) => {
    const capture = captureMail()
    assert.strictEqual(mail.use(), capture.mailer)
  })

  test('the next test starts with real mail delivery', ({ assert }) => {
    assert.notEqual(env.get('CAPACITYLENS_MAIL_HOST'), 'mail.wayne.example')
  })
})
