import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = await vi.hoisted(async () => {
  const { createRequestLog, readRequestTarget } = await import('@/test/fetchRequests')
  return {
    requests: createRequestLog(),
    readRequestTarget,
    reply: vi.fn<(target: { method: string; path: string }) => Response>(
      () => new Response(null, { status: 204 })
    ),
  }
})

vi.mock('@/api/fetchApi', () => ({
  fetchApi: (input: RequestInfo | URL, init?: RequestInit) => {
    mocks.requests.record(input, init)
    return Promise.resolve(mocks.reply(mocks.readRequestTarget(input, init)))
  },
  API_BULK_TIMEOUT_MS: 120_000,
}))

import { MutationObserver, QueryClient, onlineManager } from '@tanstack/react-query'
import type { MutationObserverOptions } from '@tanstack/react-query'
import { api, queryClient } from '@/api/queryClient'
import { resolveRefusalMessage, teamAccessApi } from './teamAccessApi'
import type { FetchRequest } from '@/test/fetchRequests'

/** Runs a generated route mutation as `useMutation(...).mutateAsync` does. */
function mutation<Data, Failure, Variables>(
  options: MutationObserverOptions<Data, Failure, Variables>
) {
  const observer = new MutationObserver(new QueryClient(), options)
  return (variables: Variables) => observer.mutate(variables)
}

const sendInvitation = () => mutation(api.api.invitations.store.mutationOptions())
const sendResourceLink = () => mutation(api.api.memberResourceLink.update.mutationOptions())
const sendUnlink = () => mutation(api.api.memberResourceLink.destroy.mutationOptions())

// A 2xx answer arrives inside the `{ data }` envelope; a refusal is flat.
const json = (body: unknown, status = 200) =>
  Response.json(status < 300 ? { data: body } : body, { status })

const refusal = (status: number, code: string, message: string) =>
  Response.json({ errors: [{ code, message }] }, { status })

// The company-wide Team read fields a test does not look at.
const TEAM_FIELDS = {
  viewerRole: 'owner',
  linkedResourceIds: [],
  ownershipCandidates: [],
  signInTrackingEnabled: false,
  resourceCandidates: [],
}

function replyTeam(team: () => unknown) {
  mocks.reply.mockImplementation(() => json(team()))
}

// The server mints the operation identity for a request that carries none, so the browser sends none.
function expectPlainRequest(sent: FetchRequest | undefined, method: string): void {
  expect(sent?.method).toBe(method)
  expect(sent?.credentials).toBe('include')
  expect(sent?.headers.has('idempotency-key')).toBe(false)
  expect(sent?.headers.has('x-account-operation-id')).toBe(false)
}

beforeEach(() => {
  mocks.requests.clear()
  mocks.reply.mockReset().mockImplementation(() => new Response(null, { status: 204 }))
})
afterEach(() => vi.restoreAllMocks())

describe('teamAccessApi operation outcomes', () => {
  it('classifies an in-progress operation as an unknown outcome', async () => {
    mocks.reply.mockReturnValue(refusal(409, 'E_COMMAND_IN_PROGRESS', 'Still running.'))

    await expect(
      teamAccessApi.createInvitation(sendInvitation(), {
        companyId: 'company-1',
        role: 'viewer',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({ kind: 'unknown', status: 409, message: 'Still running.' })
  })

  it('reports a pending invitation for the address as already invited', async () => {
    mocks.reply.mockReturnValue(
      refusal(409, 'E_ACCOUNT_KIT_INVITATION_PENDING', 'Account request rejected.')
    )

    await expect(
      teamAccessApi.createInvitation(sendInvitation(), {
        companyId: 'company-1',
        role: 'viewer',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({ kind: 'alreadyInvited', status: 409 })
  })

  it('reports a terminal refusal with the server sentence', async () => {
    mocks.reply.mockReturnValue(refusal(503, 'E_MAIL_UNAVAILABLE', 'Mail is unavailable.'))

    await expect(
      teamAccessApi.createInvitation(sendInvitation(), {
        companyId: 'company-1',
        role: 'viewer',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({ kind: 'rejected', status: 503, message: 'Mail is unavailable.' })
  })
})

describe('teamAccessApi member resource links', () => {
  it('keeps a link or unlink conflict uncertain despite a terminal-looking body', async () => {
    mocks.reply.mockImplementation(() => refusal(409, 'E_CONFLICT', 'The member link changed.'))
    await expect(
      teamAccessApi.setMemberResourceLink(sendResourceLink(), {
        companyId: 'a1',
        userId: 'u1',
        resourceId: 'r1',
        expectedRevision: null,
      })
    ).resolves.toEqual({ kind: 'unknown', status: 409, message: 'The member link changed.' })
    await expect(
      teamAccessApi.clearMemberResourceLink(sendUnlink(), 'a1', 'u1', 'revision-1')
    ).resolves.toEqual({
      kind: 'unknown',
      status: 409,
      message: 'The member link changed.',
    })
  })

  it('refuses a team write from an out-of-date View as member context with a clear sentence', async () => {
    const changed =
      'This page is out of date because View as member started or ended. Refresh the page and try again.'
    const required = 'This page is out of date. Refresh the page and try again.'
    mocks.reply.mockImplementation(() =>
      refusal(409, 'E_MASQUERADE_CONTEXT_CHANGED', 'Masquerade context changed')
    )
    await expect(
      teamAccessApi.setMemberResourceLink(sendResourceLink(), {
        companyId: 'a1',
        userId: 'u1',
        resourceId: 'r1',
        expectedRevision: null,
      })
    ).resolves.toEqual({ kind: 'rejected', status: 409, message: changed })
    await expect(
      teamAccessApi.createInvitation(sendInvitation(), {
        companyId: 'a1',
        role: 'viewer',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({ kind: 'rejected', status: 409, message: changed })
    mocks.reply.mockImplementation(() =>
      refusal(428, 'E_MASQUERADE_CONTEXT_REQUIRED', 'Masquerade context required')
    )
    await expect(
      teamAccessApi.clearMemberResourceLink(sendUnlink(), 'a1', 'u1', 'revision-1')
    ).resolves.toEqual({ kind: 'rejected', status: 428, message: required })
  })

  it.each([
    [null, 'created-revision'],
    ['prior-revision', 'changed-revision'],
  ])(
    'decodes create/change success with expected revision %s',
    async (expectedRevision, revision) => {
      mocks.reply.mockReturnValue(json({ resourceId: 'r1', revision }))
      await expect(
        teamAccessApi.setMemberResourceLink(sendResourceLink(), {
          companyId: 'a1',
          userId: 'u1',
          resourceId: 'r1',
          expectedRevision,
        })
      ).resolves.toEqual({ kind: 'ok', status: 200, value: { resourceId: 'r1', revision } })
    }
  )

  it('preserves a structured refusal and throws on an unreadable success body', async () => {
    mocks.reply
      .mockReturnValueOnce(refusal(403, 'E_FORBIDDEN', 'The member link changed.'))
      .mockReturnValueOnce(
        new Response('{', { status: 200, headers: { 'content-type': 'application/json' } })
      )
    const input = {
      companyId: 'a1',
      userId: 'u1',
      resourceId: 'r1',
      expectedRevision: null,
    }
    await expect(teamAccessApi.setMemberResourceLink(sendResourceLink(), input)).resolves.toEqual({
      kind: 'rejected',
      status: 403,
      message: 'The member link changed.',
    })
    await expect(teamAccessApi.setMemberResourceLink(sendResourceLink(), input)).rejects.toThrow(
      'The server returned an invalid response.'
    )
  })

  it('routes member-resource operations without operation headers', async () => {
    mocks.reply.mockReturnValueOnce(json({ resourceId: 'resource / one', revision: 'revision-1' }))
    await teamAccessApi.setMemberResourceLink(sendResourceLink(), {
      companyId: 'company / one',
      userId: 'person / one',
      resourceId: 'resource / one',
      expectedRevision: null,
    })
    await teamAccessApi.clearMemberResourceLink(
      sendUnlink(),
      'company / one',
      'person / one',
      'revision-1'
    )

    const [link, unlink] = await mocks.requests.read()
    expect(link?.path).toBe(
      '/api/v1/companies/company%20%2F%20one/members/person%20%2F%20one/resource-link'
    )
    expectPlainRequest(link, 'PUT')
    expect(JSON.parse(String(link?.body))).toEqual({
      resourceId: 'resource / one',
      expectedRevision: null,
    })

    expect(unlink?.path).toBe(link?.path)
    expectPlainRequest(unlink, 'DELETE')
    expect(JSON.parse(String(unlink?.body))).toEqual({ expectedRevision: 'revision-1' })
  })
})

describe('teamAccessApi invitation list', () => {
  it('reads one page with its page and search, keeps only invitable roles with their dates and names each by a string id', async () => {
    const row = { expiresAt: '2026-08-27T10:00:00.000Z', createdAt: '2026-07-27T10:00:00.000Z' }
    mocks.reply.mockImplementation(() =>
      Response.json({
        data: [
          { ...row, id: 1, role: 'viewer', preauthEmail: 'selina@wayne.test' },
          { ...row, id: 2, role: 'owner', preauthEmail: 'bruce@wayne.test' },
          { ...row, id: 3, role: 'auditor', preauthEmail: 'harley@wayne.test' },
          { ...row, id: 4, role: 'editor', preauthEmail: 'dick@wayne.test', expiresAt: null },
        ],
        metadata: { currentPage: 2, perPage: 25, total: 29, lastPage: 2 },
      })
    )

    const read = await teamAccessApi.listInvitations('company / one', {
      page: 2,
      search: 'wayne',
    })
    await teamAccessApi.listInvitations('company / one', { page: 1, search: '' })

    const sent = await mocks.requests.read()
    expect(sent.map(({ path }) => path)).toEqual([
      '/api/v1/companies/company%20%2F%20one/invitations?page=2&search=wayne',
      '/api/v1/companies/company%20%2F%20one/invitations?page=1',
    ])
    expect(read).toEqual({
      kind: 'ok',
      status: 200,
      value: {
        invitations: [{ ...row, id: '1', role: 'viewer', preauthEmail: 'selina@wayne.test' }],
        page: { currentPage: 2, perPage: 25, total: 29 },
      },
    })
  })
})

describe('teamAccessApi invitation creation', () => {
  it.each([
    [201, true, null],
    [202, false, null],
  ])('reports whether a %s invitation was emailed', async (status, emailed, inviteUrl) => {
    mocks.reply.mockReturnValue(json({ id: 1, emailed }, status))
    const input = { companyId: 'a1', role: 'editor' as const, email: 'selina@wayne.test' }

    await expect(teamAccessApi.createInvitation(sendInvitation(), input)).resolves.toEqual({
      kind: 'ok',
      status,
      value: { emailed, inviteUrl, linkUnavailable: false, invitation: null },
    })
    const [sent] = await mocks.requests.read()
    expect(JSON.parse(String(sent?.body))).toEqual(input)
  })

  it('decodes a one-time copyable inviteUrl alongside the invitation view when mail is not configured', async () => {
    const inviteUrl = 'https://app.example.test/invitation#token=secret-token'
    const view = {
      id: 1,
      role: 'editor',
      preauthEmail: 'selina@wayne.test',
      expiresAt: '2026-10-08T00:00:00.000Z',
      createdAt: '2026-10-01T00:00:00.000Z',
    }
    const expectedInvitation = {
      id: '1',
      role: 'editor',
      preauthEmail: 'selina@wayne.test',
      expiresAt: '2026-10-08T00:00:00.000Z',
      createdAt: '2026-10-01T00:00:00.000Z',
    }
    mocks.reply.mockReturnValueOnce(json({ ...view, emailed: false, inviteUrl }, 201))
    await expect(
      teamAccessApi.createInvitation(sendInvitation(), {
        companyId: 'a1',
        role: 'editor',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({
      kind: 'ok',
      status: 201,
      value: {
        emailed: false,
        inviteUrl,
        linkUnavailable: false,
        invitation: expectedInvitation,
      },
    })

    mocks.reply.mockReturnValueOnce(json({ ...view, emailed: false, inviteUrl }, 200))
    await expect(
      teamAccessApi.resendInvitation(
        mutation(api.api.invitationDeliveries.store.mutationOptions()),
        'a1',
        '1'
      )
    ).resolves.toEqual({
      kind: 'ok',
      status: 200,
      value: {
        emailed: false,
        inviteUrl,
        linkUnavailable: false,
        invitation: expectedInvitation,
      },
    })

    mocks.reply.mockReturnValueOnce(
      json({ committed: true, emailed: false, linkUnavailable: true }, 202)
    )
    await expect(
      teamAccessApi.resendInvitation(
        mutation(api.api.invitationDeliveries.store.mutationOptions()),
        'a1',
        '1'
      )
    ).resolves.toEqual({
      kind: 'ok',
      status: 202,
      value: { emailed: false, inviteUrl: null, linkUnavailable: true, invitation: null },
    })
  })

  it('decodes the returned invitation view on 201 creation and 200 resend', async () => {
    const view = {
      id: 42,
      role: 'editor',
      preauthEmail: 'selina@wayne.test',
      expiresAt: '2026-10-08T00:00:00.000Z',
      createdAt: '2026-10-01T00:00:00.000Z',
    }
    const expected = {
      id: '42',
      role: 'editor',
      preauthEmail: 'selina@wayne.test',
      expiresAt: '2026-10-08T00:00:00.000Z',
      createdAt: '2026-10-01T00:00:00.000Z',
    }
    mocks.reply.mockReturnValueOnce(json({ ...view, emailed: true }, 201))
    await expect(
      teamAccessApi.createInvitation(sendInvitation(), {
        companyId: 'a1',
        role: 'editor',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({
      kind: 'ok',
      status: 201,
      value: { emailed: true, inviteUrl: null, linkUnavailable: false, invitation: expected },
    })

    mocks.reply.mockReturnValueOnce(json({ ...view, emailed: true }, 200))
    await expect(
      teamAccessApi.resendInvitation(
        mutation(api.api.invitationDeliveries.store.mutationOptions()),
        'a1',
        '42'
      )
    ).resolves.toEqual({
      kind: 'ok',
      status: 200,
      value: { emailed: true, inviteUrl: null, linkUnavailable: false, invitation: expected },
    })

    mocks.reply.mockReturnValueOnce(json({ committed: true, emailed: false }, 202))
    await expect(
      teamAccessApi.resendInvitation(
        mutation(api.api.invitationDeliveries.store.mutationOptions()),
        'a1',
        '42'
      )
    ).resolves.toEqual({
      kind: 'ok',
      status: 202,
      value: { emailed: false, inviteUrl: null, linkUnavailable: false, invitation: null },
    })
  })
})

describe('teamAccessApi writes while the browser reports offline', () => {
  afterEach(() => onlineManager.setOnline(true))

  it('sends the write and answers it instead of pausing until reconnection', async () => {
    onlineManager.setOnline(false)
    mocks.reply.mockReturnValue(json({ id: 1, emailed: true }, 201))
    const observer = new MutationObserver(queryClient, api.api.invitations.store.mutationOptions())
    const input = { companyId: 'a1', role: 'editor' as const, email: 'selina@wayne.test' }

    await expect(
      teamAccessApi.createInvitation((variables) => observer.mutate(variables), input)
    ).resolves.toEqual({
      kind: 'ok',
      status: 201,
      value: { emailed: true, inviteUrl: null, linkUnavailable: false, invitation: null },
    })
    expect(await mocks.requests.read()).toHaveLength(1)
  })
})

describe('teamAccessApi routes', () => {
  it('reads the Team read of the encoded company', async () => {
    replyTeam(() => TEAM_FIELDS)
    await teamAccessApi.getTeam('company / one')

    const sent = await mocks.requests.read()
    expect(sent.map(({ path }) => path)).toEqual(['/api/v1/companies/company%20%2F%20one/team'])
    expectPlainRequest(sent[0], 'GET')
  })

  it('reads one member list page with its status, page and search', async () => {
    const member = { userId: 'selina', role: 'editor', status: 'active' }
    mocks.reply.mockImplementation(() =>
      Response.json({
        data: [member],
        metadata: { currentPage: 2, perPage: 25, total: 26, lastPage: 2 },
      })
    )

    const read = await teamAccessApi.listMembers('company-1', {
      status: 'active',
      page: 2,
      search: 'Selina',
    })
    await teamAccessApi.listMembers('company-1', { status: 'suspended', page: 1, search: '' })

    const sent = await mocks.requests.read()
    expect(sent.map(({ path }) => path)).toEqual([
      '/api/v1/companies/company-1/members?status=active&page=2&search=Selina',
      '/api/v1/companies/company-1/members?status=suspended&page=1',
    ])
    expect(read).toEqual({
      kind: 'ok',
      status: 200,
      value: { members: [member], page: { currentPage: 2, perPage: 25, total: 26 } },
    })
  })

  it('sends the bound proof to the typed ownership route', async () => {
    mocks.reply.mockReturnValue(json({ fromUserId: 'bruce', toUserId: 'selina' }))
    await expect(
      teamAccessApi.transferOwnership(
        mutation(api.api.ownershipTransfers.store.mutationOptions()),
        {
          companyId: 'company / one',
          targetUserId: 'person / one',
          confirmationId: 'proof-1',
        }
      )
    ).resolves.toEqual({
      kind: 'ok',
      status: 200,
      value: { fromUserId: 'bruce', toUserId: 'selina' },
    })

    const [sent] = await mocks.requests.read()
    expect(sent?.path).toBe('/api/v1/companies/company%20%2F%20one/ownership-transfer')
    expectPlainRequest(sent, 'POST')
    expect(sent?.headers.get('content-type')).toBe('application/json')
    expect(JSON.parse(String(sent?.body))).toEqual({
      toUserId: 'person / one',
      confirmationId: 'proof-1',
    })
  })

  it('routes role, status, invitation and revocation writes with safe path encoding', async () => {
    await teamAccessApi.changeMemberRole(
      mutation(api.api.members.update.mutationOptions()),
      'company / one',
      'person / one',
      'editor'
    )
    await teamAccessApi.changeMemberStatus(
      mutation(api.api.memberStatus.update.mutationOptions()),
      'company / one',
      'person / one',
      'suspended'
    )
    mocks.reply.mockReturnValueOnce(json({ emailed: true }, 201))
    await teamAccessApi.createInvitation(sendInvitation(), {
      companyId: 'company / one',
      role: 'viewer',
      email: 'selina@wayne.test',
    })
    await teamAccessApi.revokeInvitation(
      mutation(api.api.invitations.destroy.mutationOptions()),
      'company / one',
      'invite / one'
    )

    const sent = await mocks.requests.read()
    expect(sent.map(({ path }) => path)).toEqual([
      '/api/v1/companies/company%20%2F%20one/members/person%20%2F%20one',
      '/api/v1/companies/company%20%2F%20one/members/person%20%2F%20one/status',
      '/api/v1/invitations',
      '/api/v1/companies/company%20%2F%20one/invitations/invite%20%2F%20one',
    ])
    const methods = ['PUT', 'PATCH', 'POST', 'DELETE']
    methods.forEach((method, index) => expectPlainRequest(sent[index], method))
    expect(sent[0]?.body).toBe(JSON.stringify({ role: 'editor' }))
    expect(sent[1]?.body).toBe(JSON.stringify({ status: 'suspended' }))
    expect(JSON.parse(String(sent[2]?.body))).toEqual({
      companyId: 'company / one',
      role: 'viewer',
      email: 'selina@wayne.test',
    })
  })
})

describe('rejectionMessage', () => {
  // Only a `rejected` outcome carries a sentence the server wrote about the user's request. An
  // unknown outcome describes the client's own uncertainty, so the caller's operation-specific
  // fallback stays the better thing to show.
  it("prefers the server's sentence on a rejection", () => {
    expect(
      resolveRefusalMessage(
        { kind: 'rejected', status: 409, message: 'That member owns the company.' },
        'fallback'
      )
    ).toBe('That member owns the company.')
  })

  it('falls back when a refusal carried no sentence', () => {
    expect(
      resolveRefusalMessage({ kind: 'rejected', status: 403, message: null }, 'fallback')
    ).toBe('fallback')
  })

  it('falls back rather than showing a blank toast for an empty refusal message', () => {
    expect(resolveRefusalMessage({ kind: 'rejected', status: 403, message: '' }, 'fallback')).toBe(
      'fallback'
    )
  })

  it("keeps the caller's sentence for an unknown outcome", () => {
    expect(
      resolveRefusalMessage(
        { kind: 'unknown', status: 502, message: 'Gateway timeout.' },
        'fallback'
      )
    ).toBe('fallback')
  })

  it("keeps the caller's sentence for a success handed to it defensively", () => {
    expect(resolveRefusalMessage<true>({ kind: 'ok', status: 204, value: true }, 'fallback')).toBe(
      'fallback'
    )
  })
})

describe('teamAccessApi admission requests', () => {
  it('reads one admission request list page with its status, search and cursor', async () => {
    mocks.reply.mockImplementation(() =>
      Response.json({
        data: [
          {
            userId: 7,
            email: 'bruce@wayne.test',
            requestedAt: 'not-a-date',
            invitation: { role: 'editor' },
          },
          { userId: '8', email: 'jason@wayne.test', requestedAt: null, invitation: null },
        ],
        metadata: { nextCursor: 'next-page' },
      })
    )

    const read = await teamAccessApi.listAdmissionRequests({
      status: 'rejected',
      search: 'wayne',
      cursor: 'opaque',
    })
    await teamAccessApi.listAdmissionRequests({ status: 'pending' })

    const sent = await mocks.requests.read()
    expect(sent.map(({ path }) => path)).toEqual([
      '/api/v1/admission/requests?status=rejected&search=wayne&cursor=opaque',
      '/api/v1/admission/requests?status=pending',
    ])
    expect(read).toEqual({
      kind: 'ok',
      status: 200,
      value: {
        requests: [
          {
            userId: '7',
            email: 'bruce@wayne.test',
            requestedAt: 'not-a-date',
            invitedRole: 'editor',
            approval: 'rejected',
          },
          {
            userId: '8',
            email: 'jason@wayne.test',
            requestedAt: null,
            invitedRole: null,
            approval: 'rejected',
          },
        ],
        nextCursor: 'next-page',
      },
    })
  })

  it('preserves credentials and cancellation signal on team reads', async () => {
    const controller = new AbortController()
    replyTeam(() => {
      controller.abort()
      return TEAM_FIELDS
    })

    await expect(teamAccessApi.getTeam('company-1', controller.signal)).resolves.toMatchObject({
      kind: 'ok',
    })
    const requests = await mocks.requests.read()
    expect(requests).toHaveLength(1)
    for (const request of requests) {
      expect(request.credentials).toBe('include')
      expect(request.signal.aborted).toBe(true)
    }
  })

  it.each(['approve', 'reject'] as const)(
    'sends %s in the body of the one decisions route',
    async (decision) => {
      await teamAccessApi.decideAdmission(
        mutation(api.api.admissionDecisions.store.mutationOptions()),
        'user 1',
        decision
      )
      const [sent] = await mocks.requests.read()
      expect(sent?.method).toBe('POST')
      expect(sent?.path).toBe('/api/v1/admission/requests/user%201/decisions')
      expect(JSON.parse(String(sent?.body))).toEqual({ decision })
      expect(sent?.credentials).toBe('include')
    }
  )
})
