import { test } from '@japa/runner'
import {
  resetAuthenticatedData,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { postRaw } from '#tests/helpers/data/raw_http'

test.group('HTTP parser regressions', (group) => {
  group.setup(() => freshDatabase())

  test('removes the CSP report endpoint', async ({ client, assert }) => {
    const response = await client
      .post('/api/v1/security/csp-report')
      .header('sec-fetch-site', 'same-origin')
      .json({ report: 'ignored' })
      .send()
    assert.equal(response.status(), 404)
    assert.deepEqual(response.body(), { errors: [{ code: 'E_NOT_FOUND', message: 'Not found.' }] })
  })

  test('maps actual oversized form and unsupported encoding parser failures safely', async ({
    client,
    assert,
  }) => {
    // The raw requests below bypass Japa, so they carry a real sign-in's session cookie.
    const { cookie } = await resetAuthenticatedData(client, true)
    const context = await withSessionCookie(client.visit('api.masquerade.show'), cookie).send()
    context.assertStatus(200)
    const masqueradeToken = (context.body()!.data as unknown as { masqueradeToken?: unknown })
      .masqueradeToken
    assert.isString(masqueradeToken)
    const oversized = await postRaw(
      '/api/v1/companies/a-studio/example-data',
      Buffer.from(`value=${'x'.repeat(1_100_000)}`),
      'application/x-www-form-urlencoded',
      { 'x-masquerade-context': masqueradeToken as string },
      cookie
    )
    assert.equal(oversized.statusCode, 413)
    assert.deepEqual(JSON.parse(oversized.body), {
      errors: [{ code: 'E_PAYLOAD_TOO_LARGE', message: 'Request body is too large.' }],
    })

    const unsupported = await postRaw(
      '/api/v1/companies/a-studio/example-data',
      Buffer.from('value=x'),
      'application/x-www-form-urlencoded',
      { 'content-encoding': 'compress', 'x-masquerade-context': masqueradeToken as string },
      cookie
    )
    assert.equal(unsupported.statusCode, 415)
    assert.deepEqual(JSON.parse(unsupported.body), {
      errors: [{ code: 'E_UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported media type.' }],
    })
  })
})
