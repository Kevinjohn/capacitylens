import { afterEach, describe, expect, it, vi } from 'vitest'
import { readInvitationPreview, signUpWithInvitation } from './invitationSignUpApi'
import { createRequestLog } from '@/test/fetchRequests'

const requests = createRequestLog()
const answer = (response: Response) => {
  requests.clear()
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    requests.record(input, init)
    return response.clone()
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('invitation sign-up client', () => {
  it.each([
    [Response.json({ data: { email: 'diana@themyscira.example', role: 'editor' } }), 'ok'],
    [Response.json({ data: { email: 42 } }), 'unavailable'],
    [Response.json(null), 'unavailable'],
    [new Response(null, { status: 400 }), 'invalid'],
    [new Response(null, { status: 404 }), 'invalid'],
    [new Response(null, { status: 422 }), 'invalid'],
    [new Response(null, { status: 503 }), 'unavailable'],
  ])('reads a preview answer as a typed result', async (response, kind) => {
    answer(response)
    await expect(readInvitationPreview('token-1')).resolves.toMatchObject({ kind })
  })

  it.each([
    ['a string', 'Themyscira Embassy', 'Themyscira Embassy'],
    ['missing', undefined, null],
    ['not a string', 42, null],
  ])('maps a %s companyName from the preview body', async (_label, companyName, expected) => {
    answer(
      Response.json({ data: { email: 'diana@themyscira.example', role: 'editor', companyName } })
    )
    await expect(readInvitationPreview('token-1')).resolves.toEqual({
      kind: 'ok',
      preview: {
        email: 'diana@themyscira.example',
        companyId: null,
        role: 'editor',
        companyName: expected,
      },
    })
  })

  it.each([
    [new Response(null, { status: 202 }), { kind: 'signed-up' }],
    [new Response(null, { status: 502 }), { kind: 'uncertain' }],
    [
      Response.json(
        { errors: [{ code: 'E_INVALID_TOKEN', message: 'Refused.' }] },
        { status: 400 }
      ),
      { kind: 'invalid-token' },
    ],
    [
      Response.json({ errors: [{ code: 'E_EMAIL_IN_USE', message: 'Refused.' }] }, { status: 409 }),
      { kind: 'email-in-use' },
    ],
    [
      Response.json({ errors: [{ message: 'Name is too long.' }] }, { status: 422 }),
      { kind: 'refused', message: 'Name is too long.' },
    ],
  ])('reads a sign-up answer as a typed result', async (response, result) => {
    answer(response)
    await expect(
      signUpWithInvitation('token-1', { name: 'Diana Prince', password: 'lasso-of-truth' })
    ).resolves.toEqual(result)
  })

  it('sends the invitation bearer in each request body', async () => {
    answer(new Response(null, { status: 404 }))
    await readInvitationPreview('token / one')
    const [preview] = await requests.read()
    answer(new Response(null, { status: 202 }))
    await signUpWithInvitation('token / one', { name: 'New user', password: 'example-password' })
    const [acceptance] = await requests.read()

    expect(preview).toMatchObject({
      method: 'POST',
      path: '/api/v1/invitations/preview',
      body: JSON.stringify({ token: 'token / one' }),
      credentials: 'include',
    })
    expect(acceptance).toMatchObject({
      method: 'POST',
      path: '/api/v1/invitations/acceptance',
      body: JSON.stringify({
        name: 'New user',
        password: 'example-password',
        token: 'token / one',
      }),
    })
  })
})
