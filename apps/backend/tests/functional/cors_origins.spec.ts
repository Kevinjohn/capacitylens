import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { E_ORIGIN_GUARD_REJECTED, defineConfig } from '@kevinjohn/adonisjs-origin-guard'
import HttpExceptionHandler from '#exceptions/handler'
import { publicOrigin } from '#config/public_origin'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resolveCorsOrigins, appendDevelopmentWebOrigins } from '#config/cors'

test.group('CORS origin defaults', () => {
  test('CORS uses finite development origins and no production cross-origin defaults', ({
    assert,
  }) => {
    assert.lengthOf(resolveCorsOrigins(undefined, 'development'), 4)
    assert.deepEqual(resolveCorsOrigins(undefined, 'production'), [])
    assert.deepEqual(resolveCorsOrigins('https://wayne.example', 'production'), [
      'https://wayne.example',
    ])
    for (const invalid of ['*', 'https://wayne.example/path', 'https://user@wayne.example'])
      assert.throws(() => resolveCorsOrigins(invalid, 'production'))
  })

  test('production trusts only HTTPS for each extra write origin', ({ assert }) => {
    const guard = (allowedOrigins: string[], environment: 'production' | 'development') =>
      defineConfig({ publicOrigin: 'https://capacity.wayne.example', allowedOrigins, environment })
    assert.throws(() => guard(['http://192.168.1.20:3333'], 'production'))
    assert.doesNotThrow(() => guard(['https://lan.wayne.example'], 'production'))
    assert.doesNotThrow(() => guard(['http://192.168.1.20:3333'], 'development'))
  })

  test('only a development server appends the dev launcher web origins', ({ assert }) => {
    const configured = ['https://wayne.example']
    const lane = 'http://localhost:5176,http://127.0.0.1:5176'
    assert.deepEqual(appendDevelopmentWebOrigins(configured, lane, 'development'), [
      'https://wayne.example',
      'http://localhost:5176',
      'http://127.0.0.1:5176',
    ])
    for (const environment of ['production', 'test'])
      assert.deepEqual(appendDevelopmentWebOrigins(configured, lane, environment), configured)
    assert.deepEqual(appendDevelopmentWebOrigins(configured, undefined, 'development'), configured)
  })
})

// An unmatched route answers 404 once the origin guard admits the write, and 403 when it refuses.
test.group('unsafe-request origin guard', (group) => {
  group.setup(() => freshDatabase())
  test('is registered: admits the public origin and refuses a hostile one', async ({
    client,
    assert,
  }) => {
    const admitted = await client
      .post('/api/v1/no-such-route')
      .headers({ origin: publicOrigin.origin })
    admitted.assertStatus(404)
    const refused = await client
      .post('/api/v1/no-such-route')
      .headers({ origin: 'http://evil.example', accept: 'text/html' })
    refused.assertStatus(403)
    assert.match(refused.header('content-type')!, /^application\/json/)
    assert.equal(refused.header('x-content-type-options'), 'nosniff')
    assert.equal(refused.header('x-frame-options'), 'DENY')
    assert.deepEqual(refused.body(), {
      errors: [{ code: 'E_ORIGIN_GUARD_REJECTED', message: 'Cross-site request rejected.' }],
    })
    assert.equal(refused.header('cache-control'), 'no-store')
  })
  test('a refusal answers JSON after another response type was selected', async ({ assert }) => {
    const ctx = await testUtils.createHttpContext()
    ctx.response.type('html')
    await new HttpExceptionHandler().handle(new E_ORIGIN_GUARD_REJECTED(), ctx)
    assert.equal(ctx.response.getStatus(), 403)
    assert.match(String(ctx.response.getHeader('content-type')), /^application\/json/)
  })
})
