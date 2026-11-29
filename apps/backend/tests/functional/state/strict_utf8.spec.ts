import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  resetAuthenticatedData,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import { request as httpRequest } from 'node:http'

test.group('framework JSON parsing', (group) => {
  function postRawJson(
    body: Buffer,
    cookieHeader: string,
    masqueradeToken: string
  ): Promise<{ statusCode: number | undefined; body: string }> {
    return new Promise((resolve, reject) => {
      const port = Number(process.env.CAPACITYLENS_TEST_HTTP_PORT)
      const request = httpRequest(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/v1/companies/a-studio/planning/mutations',
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'content-length': body.length,
            'cookie': cookieHeader,
            'sec-fetch-site': 'same-origin',
            'X-Masquerade-Context': masqueradeToken,
          },
        },
        (response) => {
          const chunks: Buffer[] = []
          response.on('data', (chunk: Buffer) => chunks.push(chunk))
          response.on('end', () =>
            resolve({
              statusCode: response.statusCode,
              body: Buffer.concat(chunks).toString('utf8'),
            })
          )
        }
      )
      request.on('error', reject)
      request.end(body)
    })
  }

  async function readContextToken(
    client: Parameters<typeof resetAuthenticatedData>[0],
    cookie: string
  ) {
    const response = await withSessionCookie(client.visit('api.masquerade.show'), cookie).send()
    response.assertStatus(200)
    const token = (response.body()!.data as { masqueradeToken?: unknown }).masqueradeToken
    if (typeof token !== 'string' || !token)
      throw new Error('The authenticated fixture did not provide a masquerade context.')
    return token
  }

  group.setup(() => freshDatabase())

  test('passes malformed UTF-8 bytes through parsing to typed route validation', async ({
    client,
    assert,
  }) => {
    const session = await resetAuthenticatedData(client, true)
    const token = await readContextToken(client, session.cookie)
    const body = Buffer.concat([
      Buffer.from('{"intent":"', 'utf8'),
      Buffer.from([0xc3, 0x28]),
      Buffer.from('"}', 'utf8'),
    ])
    const response = await postRawJson(body, session.cookieHeader, token)

    assert.equal(response.statusCode, 422)
    assert.isNotEmpty(JSON.parse(response.body).errors)
  })

  test('passes valid non-ASCII UTF-8 JSON bytes to normal route validation', async ({
    client,
    assert,
  }) => {
    const session = await resetAuthenticatedData(client, true)
    const token = await readContextToken(client, session.cookie)
    const body = Buffer.from('{"intent":"café"}', 'utf8')
    const response = await postRawJson(body, session.cookieHeader, token)

    assert.equal(response.statusCode, 422)
    assert.isNotEmpty(JSON.parse(response.body).errors)
  })
})
