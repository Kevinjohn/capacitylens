import { test } from '@japa/runner'
import { signInValidator } from '#validators/session'
import { signUpValidator } from '#validators/new_account'
import { admissionQueryValidator } from '#validators/admission'

test.group('ordinary request validator normalization', () => {
  test('normalizes account email without adding password transformations', async ({ assert }) => {
    const password = '  krypton-password-2026  '
    assert.deepEqual(
      await signInValidator.validate({
        email: ' Clark.Kent@Wayne.example ',
        password,
        headers: {},
      }),
      {
        email: 'clark.kent@wayne.example',
        password,
        headers: {},
      }
    )
    assert.deepEqual(
      await signUpValidator.validate({
        email: ' Clark.Kent@Wayne.example ',
        name: '  Clark Kent  ',
        headers: {},
      }),
      {
        email: 'clark.kent@wayne.example',
        name: 'Clark Kent',
        headers: {},
      }
    )
  })

  test('retains the email-shape rules instead of adopting deliverability validation', async ({
    assert,
  }) => {
    const input = { email: 'CLARK@WAYNE', password: '', headers: {} }
    assert.deepEqual(await signInValidator.validate(input), {
      email: 'clark@wayne',
      password: '',
      headers: {},
    })
    await assert.rejects(() =>
      signInValidator.validate({ email: 'clark\u0000@wayne', password: '', headers: {} })
    )
  })

  test('bounds names by code points and opaque cursors by code units', async ({ assert }) => {
    const details = { email: 'clark@wayne.example', headers: {} }
    // U+1D49C is a letter outside the Basic Multilingual Plane: one code point, two UTF-16 units.
    const astralLetter = '\u{1D49C}'
    const allowed = await signUpValidator.validate({ ...details, name: astralLetter.repeat(100) })
    assert.equal([...allowed.name].length, 100)
    await assert.rejects(() =>
      signUpValidator.validate({ ...details, name: astralLetter.repeat(101) })
    )
    // Account names follow the product-wide name rule, which refuses emoji.
    await assert.rejects(() => signUpValidator.validate({ ...details, name: 'Clark 😀' }))
    assert.deepEqual(
      await admissionQueryValidator.validate({ cursor: '😀'.repeat(256), extra: true }),
      { cursor: '😀'.repeat(256) }
    )
    await assert.rejects(() => admissionQueryValidator.validate({ cursor: '😀'.repeat(257) }))
  })
})
