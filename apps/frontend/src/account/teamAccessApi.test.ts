import { afterEach, describe, expect, it, vi } from 'vitest'
import { admissionRequests } from './admissionRequests'
import { invitationRequests } from './invitationRequests'
import { memberRequests } from './memberRequests'
import { resolveRefusalMessage, teamAccessApi } from './teamAccessApi'

const json = (body: unknown) =>
  new Response(JSON.stringify({ data: body }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

afterEach(() => vi.restoreAllMocks())

describe('teamAccessApi operation outcomes', () => {
  it('classifies an in-progress operation as an unknown outcome', async () => {
    vi.spyOn(invitationRequests, 'createInvitation').mockResolvedValue(
      Response.json(
        { errors: [{ code: 'E_COMMAND_IN_PROGRESS', message: 'Still running.' }] },
        { status: 409 }
      )
    )

    await expect(
      teamAccessApi.createInvitation({
        companyId: 'company-1',
        role: 'viewer',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({ kind: 'unknown', status: 409, message: 'Still running.' })
  })

  it('reports a pending invitation for the address as already invited', async () => {
    vi.spyOn(invitationRequests, 'createInvitation').mockResolvedValue(
      Response.json(
        {
          errors: [
            { code: 'E_ACCOUNT_KIT_INVITATION_PENDING', message: 'Account request rejected.' },
          ],
        },
        { status: 409 }
      )
    )

    await expect(
      teamAccessApi.createInvitation({
        companyId: 'company-1',
        role: 'viewer',
        email: 'selina@wayne.test',
      })
    ).resolves.toEqual({ kind: 'alreadyInvited', status: 409 })
  })

  it('decodes an equivalent successful status instead of reporting a rejected operation', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(invitationRequests, 'createInvitation').mockResolvedValue(
      new Response(JSON.stringify({ data: { emailed: true } }), { status: 200 })
    )

    await expect(
      teamAccessApi.createInvitation({
        companyId: 'company-1',
        role: 'viewer',
        email: 'selina@wayne.test',
      })
    ).resolves.toMatchObject({ kind: 'ok', status: 200, value: { emailed: true } })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('equivalent success 200'))
  })
})

describe('teamAccessApi directory validation', () => {
  it('defaults absent additive fields and contains unsupported rows', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(memberRequests, 'listMembers').mockResolvedValue(
      json({
        members: [
          {
            userId: 'legacy-user',
            role: 'viewer',
            status: 'active',
            createdAt: '2026-07-27T10:00:00.000Z',
            name: 'Legacy',
            email: null,
            isSelf: false,
            manage: false,
          },
          {
            // A row without the server's management decision never grants controls.
            userId: 'undecided-user',
            role: 'viewer',
            status: 'active',
            createdAt: '2026-07-27T10:00:00.000Z',
            name: 'Undecided',
            email: null,
            isSelf: false,
          },
          {
            userId: 'future-user',
            role: 'super-admin',
            status: 'active',
            createdAt: '2026-07-27T10:00:00.000Z',
            name: 'Future',
            email: null,
            isSelf: false,
          },
        ],
      })
    )

    await expect(teamAccessApi.listMembers('company-1')).resolves.toMatchObject({
      kind: 'ok',
      value: {
        signInTrackingEnabled: false,
        members: [
          {
            userId: 'legacy-user',
            signInConfirmed: null,
          },
        ],
      },
    })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('unsupported member-directory row'))
  })

  it.each(['false', null] as const)(
    'rejects a member whose manage flag is %j instead of a boolean',
    async (manage) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const member = {
        userId: 'member-1',
        role: 'viewer',
        status: 'active',
        createdAt: '2026-07-27T10:00:00.000Z',
        name: 'Bruce Wayne',
        email: null,
        isSelf: false,
        manage,
      }
      vi.spyOn(memberRequests, 'listMembers').mockResolvedValue(json({ members: [member] }))

      await expect(teamAccessApi.listMembers('company-1')).resolves.toMatchObject({
        kind: 'invalid',
      })
    }
  )
})

describe('teamAccessApi member resource links', () => {
  it('keeps a link or unlink conflict uncertain despite a terminal-looking body', async () => {
    const conflict = () =>
      Response.json(
        { errors: [{ code: 'E_CONFLICT', message: 'The member link changed.' }] },
        { status: 409 }
      )
    vi.spyOn(memberRequests, 'setMemberResourceLink').mockResolvedValue(conflict())
    vi.spyOn(memberRequests, 'clearMemberResourceLink').mockResolvedValue(conflict())
    await expect(
      teamAccessApi.setMemberResourceLink({
        companyId: 'a1',
        userId: 'u1',
        resourceId: 'r1',
        expectedRevision: null,
      })
    ).resolves.toEqual({ kind: 'unknown', status: 409, message: 'The member link changed.' })
    await expect(teamAccessApi.clearMemberResourceLink('a1', 'u1', 'revision-1')).resolves.toEqual({
      kind: 'unknown',
      status: 409,
      message: 'The member link changed.',
    })
  })

  it.each([
    [null, 'created-revision'],
    ['prior-revision', 'changed-revision'],
  ])(
    'decodes create/change success with expected revision %s',
    async (expectedRevision, revision) => {
      vi.spyOn(memberRequests, 'setMemberResourceLink').mockResolvedValue(
        json({ resourceId: 'r1', revision })
      )
      await expect(
        teamAccessApi.setMemberResourceLink({
          companyId: 'a1',
          userId: 'u1',
          resourceId: 'r1',
          expectedRevision,
        })
      ).resolves.toEqual({ kind: 'ok', status: 200, value: { resourceId: 'r1', revision } })
    }
  )

  it('preserves a structured refusal and contains an uncertain success body', async () => {
    vi.spyOn(memberRequests, 'setMemberResourceLink')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            errors: [{ code: 'E_FORBIDDEN', message: 'The member link changed.' }],
          }),
          {
            status: 403,
          }
        )
      )
      .mockResolvedValueOnce(new Response('', { status: 200 }))
    const input = {
      companyId: 'a1',
      userId: 'u1',
      resourceId: 'r1',
      expectedRevision: null,
    }
    await expect(teamAccessApi.setMemberResourceLink(input)).resolves.toEqual({
      kind: 'rejected',
      status: 403,
      message: 'The member link changed.',
    })
    await expect(teamAccessApi.setMemberResourceLink(input)).resolves.toMatchObject({
      kind: 'invalid',
      status: 200,
    })
  })
})

describe('teamAccessApi invitation rows', () => {
  it('drops rows without an address or an invitable role and keeps valid peers', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const row = { expiresAt: '2026-08-27T10:00:00.000Z', createdAt: '2026-07-27T10:00:00.000Z' }
    vi.spyOn(invitationRequests, 'listInvitations').mockResolvedValue(
      json({
        invites: [
          { ...row, id: 1, role: 'viewer', preauthEmail: 'selina@wayne.test' },
          { ...row, id: 2, role: 'viewer' },
          { ...row, id: 3, role: 'auditor', preauthEmail: 'harley@wayne.test' },
        ],
      })
    )

    await expect(teamAccessApi.listInvitations('company-1')).resolves.toMatchObject({
      kind: 'ok',
      value: [{ id: '1', preauthEmail: 'selina@wayne.test' }],
    })
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('unsupported invitation-directory row')
    )
  })
})

describe('teamAccessApi invitation creation', () => {
  it.each([
    [201, true],
    [202, false],
  ])('reports whether a %s invitation was emailed', async (status, emailed) => {
    const create = vi
      .spyOn(invitationRequests, 'createInvitation')
      .mockResolvedValue(new Response(JSON.stringify({ data: { id: 1, emailed } }), { status }))
    const input = { companyId: 'a1', role: 'editor' as const, email: 'selina@wayne.test' }

    await expect(teamAccessApi.createInvitation(input)).resolves.toMatchObject({
      kind: 'ok',
      value: { emailed },
    })
    expect(create).toHaveBeenCalledWith(input)
  })

  it.each(['2026-02-30T10:00:00.000Z', '0', '2026-08-27', '2026-08-27T11:00:00.000+01:00'])(
    'rejects a non-canonical invitation timestamp: %s',
    async (expiresAt) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      vi.spyOn(invitationRequests, 'listInvitations').mockResolvedValue(
        json({
          invites: [
            {
              id: 1,
              role: 'viewer',
              preauthEmail: 'selina@wayne.test',
              expiresAt,
              createdAt: '2026-07-27T10:00:00.000Z',
            },
          ],
        })
      )

      await expect(teamAccessApi.listInvitations('company-1')).resolves.toMatchObject({
        kind: 'invalid',
      })
    }
  )
})

describe('teamAccessApi duplicate validation', () => {
  it('rejects duplicate member identities', async () => {
    const member = {
      userId: 'user-1',
      role: 'viewer',
      status: 'active',
      createdAt: '2026-07-27T10:00:00.000Z',
      name: 'Ada',
      email: 'ada@example.test',
      isSelf: false,
    }
    vi.spyOn(memberRequests, 'listMembers').mockResolvedValue(
      json({
        members: [member, { ...member, role: 'admin' }],
      })
    )

    await expect(teamAccessApi.listMembers('company-1')).resolves.toMatchObject({
      kind: 'invalid',
    })
  })

  it('rejects duplicate invitation identities', async () => {
    const invitation = {
      id: 1,
      role: 'viewer',
      preauthEmail: 'selina@wayne.test',
      expiresAt: '2026-08-27T10:00:00.000Z',
      createdAt: '2026-07-27T10:00:00.000Z',
    }
    vi.spyOn(invitationRequests, 'listInvitations').mockResolvedValue(
      json({
        invites: [invitation, { ...invitation, role: 'editor' }],
      })
    )

    await expect(teamAccessApi.listInvitations('company-1')).resolves.toMatchObject({
      kind: 'invalid',
    })
  })
})

describe('rejectionMessage', () => {
  // Only a `rejected` outcome carries a sentence the server wrote about the user's request. The
  // other non-ok kinds describe the client's own uncertainty, so the caller's operation-specific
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

  it("keeps the caller's sentence for unknown and invalid outcomes", () => {
    expect(
      resolveRefusalMessage(
        { kind: 'unknown', status: 502, message: 'Gateway timeout.' },
        'fallback'
      )
    ).toBe('fallback')
    expect(
      resolveRefusalMessage(
        { kind: 'invalid', status: 200, message: 'The server returned an invalid response.' },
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
  it.each([
    { userId: 'bruce', email: null, requestedAt: null },
    { userId: 'bruce', email: 'bruce@wayne.test', requestedAt: 42 },
  ])('rejects an admission page with a malformed required row', async (row) => {
    const page = (data: unknown[], nextCursor: string | null) =>
      Response.json({ data, metadata: { nextCursor } })
    const list = vi
      .spyOn(admissionRequests, 'listAdmissionRequests')
      .mockImplementation(async () => page([row], null))

    await expect(teamAccessApi.listAdmissionRequests()).resolves.toMatchObject({
      kind: 'invalid',
    })
    expect(list).toHaveBeenCalledOnce()
  })

  it('accepts string requestedAt values from fresh response bodies', async () => {
    const row = { userId: 'bruce', email: 'bruce@wayne.test', requestedAt: 'not-a-date' }
    const list = vi
      .spyOn(admissionRequests, 'listAdmissionRequests')
      .mockImplementation(async (status) =>
        Response.json(
          status === 'pending'
            ? { data: [row], metadata: { nextCursor: null } }
            : { data: [], metadata: { nextCursor: null } }
        )
      )

    await expect(teamAccessApi.listAdmissionRequests()).resolves.toEqual({
      kind: 'ok',
      status: 200,
      value: [{ ...row, invitedRole: null, approval: 'pending' }],
    })
    expect(list).toHaveBeenCalledTimes(3)
  })

  it('rejects a mixed page instead of returning its valid subset or following its cursor', async () => {
    const valid = { userId: 'bruce', email: 'bruce@wayne.test', requestedAt: null }
    const malformed = { userId: 'jason', email: 'jason@wayne.test', requestedAt: 42 }
    const list = vi
      .spyOn(admissionRequests, 'listAdmissionRequests')
      .mockImplementation(async (status, cursor) => {
        if (status === 'pending' && cursor === null) {
          return Response.json({ data: [valid, malformed], metadata: { nextCursor: 'next' } })
        }
        if (status === 'pending' && cursor === 'next') {
          return Response.json({ data: [], metadata: { nextCursor: null } })
        }
        return Response.json({ data: [], metadata: { nextCursor: null } })
      })

    await expect(teamAccessApi.listAdmissionRequests()).resolves.toEqual({
      kind: 'invalid',
      status: 200,
      message: 'The server returned an invalid response.',
    })
    expect(list).toHaveBeenCalledOnce()
    expect(list).toHaveBeenCalledWith('pending', null, undefined)
  })

  it('discards earlier status rows and stops at a malformed later page', async () => {
    const valid = { userId: 'bruce', email: 'bruce@wayne.test', requestedAt: null }
    const malformed = { userId: 'jason', email: 'jason@wayne.test', requestedAt: 42 }
    const list = vi
      .spyOn(admissionRequests, 'listAdmissionRequests')
      .mockImplementation(async (status, cursor) => {
        if (status === 'pending') {
          return Response.json({ data: [valid], metadata: { nextCursor: null } })
        }
        if (status === 'rejected' && cursor === null) {
          return Response.json({ data: [malformed], metadata: { nextCursor: 'next' } })
        }
        return Response.json({ data: [], metadata: { nextCursor: null } })
      })

    await expect(teamAccessApi.listAdmissionRequests()).resolves.toEqual({
      kind: 'invalid',
      status: 200,
      message: 'The server returned an invalid response.',
    })
    expect(list.mock.calls).toEqual([
      ['pending', null, undefined],
      ['rejected', null, undefined],
    ])
  })

  it('reads every page of pending, declined and revoked records', async () => {
    const row = (userId: string) => ({ userId, email: `${userId}@wayne.test`, requestedAt: null })
    const list = vi
      .spyOn(admissionRequests, 'listAdmissionRequests')
      .mockImplementation(async (status, cursor) => {
        if (status === 'pending') {
          return cursor
            ? Response.json({ data: [row('dick')], metadata: { nextCursor: null } })
            : Response.json({ data: [row('jason')], metadata: { nextCursor: 'next' } })
        }
        if (status === 'rejected') {
          return Response.json({ data: [row('selina')], metadata: { nextCursor: null } })
        }
        return Response.json({ data: [], metadata: { nextCursor: null } })
      })

    await expect(teamAccessApi.listAdmissionRequests()).resolves.toMatchObject({
      kind: 'ok',
      value: [
        { userId: 'jason', approval: 'pending' },
        { userId: 'dick', approval: 'pending' },
        { userId: 'selina', approval: 'rejected' },
      ],
    })
    expect(list).toHaveBeenCalledWith('pending', 'next', undefined)
  })
})
