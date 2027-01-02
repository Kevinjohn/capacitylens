import { test } from '@japa/runner'
import { assertProductionPosture, envSchema } from '#start/env'

test.group('environment', () => {
  test('production refuses bootstrap, invalid limiter, and reset settings', ({ assert }) => {
    const safe = { allowReset: false, rateLimit: 300 }
    assert.doesNotThrow(() => assertProductionPosture(safe))
    assert.throws(() => assertProductionPosture({ ...safe, createAdmin: true }), /bootstrap/)
    assert.throws(
      () => assertProductionPosture({ ...safe, bootstrapPassword: 'secret' }),
      /bootstrap/
    )
    for (const rateLimit of [0, -1, 12.5, Number.NaN, 2_000_000])
      assert.throws(() => assertProductionPosture({ ...safe, rateLimit }), /RATE_LIMIT/)
    assert.throws(() => assertProductionPosture({ ...safe, allowReset: true }), /ALLOW_RESET/)
    assert.throws(
      () => assertProductionPosture({ ...safe, fixedToday: '2026-06-03' }),
      /FIXED_TODAY/
    )
    assert.throws(() => assertProductionPosture({ ...safe, demo: true }), /CAPACITYLENS_DEMO/)
  })

  test('operator numeric settings reject malformed and out-of-range input', ({ assert }) => {
    for (const key of ['CAPACITYLENS_MAIL_PORT', 'CAPACITYLENS_TEST_HTTP_PORT'] as const) {
      const validate = envSchema[key]
      assert.isUndefined(validate(key, undefined))
      assert.isUndefined(validate(key, ''))
      assert.equal(validate(key, '300'), '300')
      for (const value of ['-1', ' 100 ', '1e3', '12.5', '+100', '1000001'])
        assert.throws(() => validate(key, value), key)
    }
    assert.throws(() => envSchema.CAPACITYLENS_MAIL_PORT('CAPACITYLENS_MAIL_PORT', '0'))
    assert.throws(() => envSchema.CAPACITYLENS_MAIL_PORT('CAPACITYLENS_MAIL_PORT', '65536'))
  })

  test('the request limit and backup retention are parsed once into bounded whole numbers', ({
    assert,
  }) => {
    for (const [key, minimum, maximum] of [
      ['CAPACITYLENS_RATE_LIMIT', 0, 1_000_000],
      ['CAPACITYLENS_BACKUP_KEEP', 1, 10_000],
    ] as const) {
      const validate = envSchema[key]
      assert.isUndefined(validate(key, undefined))
      assert.isUndefined(validate(key, ''))
      assert.strictEqual(validate(key, '300'), 300)
      assert.strictEqual(validate(key, String(minimum)), minimum)
      assert.strictEqual(validate(key, String(maximum)), maximum)
      const refusal = `${key} must be an integer from ${minimum} to ${maximum}`
      for (const value of [
        '-1',
        ' 100 ',
        '1e3',
        '12.5',
        '+100',
        '0x10',
        'Infinity',
        'invalid',
        String(minimum - 1),
        String(maximum + 1),
        '9'.repeat(20),
      ])
        assert.throws(() => validate(key, value), refusal)
    }
  })

  test('typed switches and SMTP addresses accept documented values and reject unsupported ones', ({
    assert,
  }) => {
    assert.isUndefined(envSchema.CAPACITYLENS_LOG('CAPACITYLENS_LOG', undefined))
    assert.isUndefined(envSchema.CAPACITYLENS_LOG('CAPACITYLENS_LOG', ''))
    assert.equal(envSchema.CAPACITYLENS_LOG('CAPACITYLENS_LOG', '0'), '0')
    assert.equal(envSchema.CAPACITYLENS_LOG('CAPACITYLENS_LOG', '1'), '1')
    for (const value of ['verbose', 'true', 'false', '2']) {
      assert.throws(() => envSchema.CAPACITYLENS_LOG('CAPACITYLENS_LOG', value), /must be 0 or 1/)
    }
    assert.isUndefined(envSchema.CAPACITYLENS_DEMO('CAPACITYLENS_DEMO', undefined))
    assert.strictEqual(envSchema.CAPACITYLENS_DEMO('CAPACITYLENS_DEMO', '1'), true)
    assert.strictEqual(envSchema.CAPACITYLENS_DEMO('CAPACITYLENS_DEMO', 'true'), true)
    assert.strictEqual(envSchema.CAPACITYLENS_DEMO('CAPACITYLENS_DEMO', '0'), false)
    assert.strictEqual(envSchema.CAPACITYLENS_DEMO('CAPACITYLENS_DEMO', 'false'), false)
    assert.throws(() => envSchema.CAPACITYLENS_DEMO('CAPACITYLENS_DEMO', 'yes'))
    assert.throws(() => envSchema.CAPACITYLENS_MAIL_FROM('CAPACITYLENS_MAIL_FROM', 'invalid'))
    assert.throws(() =>
      envSchema.CAPACITYLENS_MAIL_HOST('CAPACITYLENS_MAIL_HOST', 'https://smtp.example.com')
    )
  })

  test('proxy trust keeps boolean values loopback-only and accepts private', ({ assert }) => {
    const key = 'CAPACITYLENS_TRUST_PROXY_HEADERS'
    const validate = envSchema[key]
    for (const value of [undefined, '', 'false', '0']) assert.equal(validate(key, value), 'off')
    for (const value of ['true', '1']) assert.equal(validate(key, value), 'loopback')
    for (const value of ['private', ' private ']) assert.equal(validate(key, value), 'private')
    for (const value of ['yes', 'PRIVATE', 'all']) assert.throws(() => validate(key, value), key)
  })

  test('proxy trust accepts an explicit list of IP addresses and CIDR ranges', ({ assert }) => {
    const key = 'CAPACITYLENS_TRUST_PROXY_HEADERS'
    const validate = envSchema[key]
    assert.deepEqual(validate(key, '10.20.0.5'), ['10.20.0.5'])
    assert.deepEqual(validate(key, '10.20.0.0/16, 192.0.2.7 ,2001:db8::/32'), [
      '10.20.0.0/16',
      '192.0.2.7',
      '2001:db8::/32',
    ])
    for (const value of [
      '10.20.0.0/33',
      '0.0.0.0/0',
      '::/0',
      '10.20.0.999',
      '10.20.0.0/abc',
      '2001:db8::/129',
      '10.20.0.5,',
      '10.20.0.5,private',
      'uniquelocal',
      'proxy.example.test',
      '10.20.0.5/255.255.0.0',
      'fe80::1%eth0',
      'fe80::1%eth0/64',
      // Names one IPv4 network but covers every IPv4 address.
      '::ffff:10.0.0.0/96',
    ])
      assert.throws(() => validate(key, value), `${key} must be true, false, 1, 0, private or a`)
  })

  test('a pinned browser-test date must be a real calendar date', ({ assert }) => {
    const key = 'CAPACITYLENS_FIXED_TODAY'
    assert.isUndefined(envSchema[key](key, undefined))
    assert.isUndefined(envSchema[key](key, ''))
    assert.equal(envSchema[key](key, '2026-06-03'), '2026-06-03')
    for (const value of ['2026-02-30', '2026-6-3', 'today'])
      assert.throws(() => envSchema[key](key, value), key)
  })

  test('default language accepts shipped locales, defaults to en, and rejects unsupported values', ({
    assert,
  }) => {
    const key = 'CAPACITYLENS_DEFAULT_LANGUAGE'
    const validate = envSchema[key]
    assert.equal(validate(key, undefined), 'en')
    assert.equal(validate(key, ''), 'en')
    assert.equal(validate(key, 'en'), 'en')
    for (const value of ['xx-unsupported', 'EN', ' en ', 'english', 'en-GB']) {
      assert.throws(
        () => validate(key, value),
        `${key} must be one of: ${validate(key, undefined)}`
      )
    }
  })

  test('passwords are secrets that stay out of logs and stringification', ({ assert }) => {
    for (const key of [
      'CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD',
      'CAPACITYLENS_MAIL_PASSWORD',
    ] as const) {
      assert.isUndefined(envSchema[key](key, undefined))
      assert.isUndefined(envSchema[key](key, ''))
      const secret = envSchema[key](key, 'wayne-manor-2026')!
      assert.equal(secret.release(), 'wayne-manor-2026')
      assert.notInclude(String(secret), 'wayne-manor-2026')
      assert.notInclude(JSON.stringify({ secret }), 'wayne-manor-2026')
    }
  })
})
