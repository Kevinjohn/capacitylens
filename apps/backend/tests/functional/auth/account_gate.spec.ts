import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'
import type { ApiRequest } from '@japa/api-client'
import type { ParsedNamedMiddleware } from '@adonisjs/core/types/http'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import { resetState } from '#tests/helpers/state_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { signedInAs, createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import { clearIdentities, createIdentity, signInThroughRoute } from '#tests/helpers/identities'
import { firstError } from '#tests/helpers/http_errors'

test.group('account gate', (group) => {
  const companyId = 'a-studio'
  const owner = 'bruce.wayne@wayne.example'
  const waiting = 'selina.kyle@wayne.example'

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    const ownerId = await createIdentity(owner, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
  })

  test('every route carries its reviewed account gate', ({ assert }) => {
    const routes = Object.values(router.toJSON()).flat()
    const access = Object.fromEntries(
      routes.map((route) => {
        // The gate runs inside the named `auth` middleware when the route names its `access`.
        const auth = [...route.middleware.all()].find(
          (entry): entry is ParsedNamedMiddleware =>
            typeof entry === 'object' && 'name' in entry && entry.name === 'auth'
        )
        return [`${route.methods.join(',')} ${route.pattern}`, auth?.args?.access ?? 'public']
      })
    )
    assert.deepEqual(access, {
      'GET,HEAD /*': 'public',
      'PUT /api/v1/auth/password': 'public',
      'PATCH /api/v1/auth/account': 'public',
      'DELETE /api/v1/auth/account': 'public',
      'POST /api/v1/auth/password-reset/preview': 'public',
      'GET,HEAD /api/v1/auth/me': 'public',
      'GET,HEAD /api/v1/bootstrap': 'public',
      'POST /api/v1/auth/password-confirmation': 'public',
      'POST /api/v1/auth/password-reset/requests': 'public',
      'PUT /api/v1/auth/password-reset': 'public',
      'POST /api/v1/auth/session': 'public',
      'DELETE /api/v1/auth/session': 'public',
      'POST /api/v1/auth/account': 'public',
      'PUT /api/v1/auth/email-verification': 'public',
      'POST /api/v1/auth/email-verification/preview': 'public',
      'POST /api/v1/auth/email-verification/requests': 'public',
      'POST /api/v1/invitations/preview': 'public',
      'POST /api/v1/invitations/acceptance': 'public',
      'GET,HEAD /api/v1/masquerade': 'public',
      'GET,HEAD /health/live': 'public',
      'GET,HEAD /health/ready': 'public',
      'GET,HEAD /api/v1/*': 'limited',
      'GET,HEAD /api/v1/admission': 'limited',
      'POST /api/v1/admission/requests': 'limited',
      'DELETE /api/v1/masquerade': 'limited',
      'GET,HEAD /api/v1/admission/requests': 'admitted',
      'POST /api/v1/admission/requests/:userId/decisions': 'admitted',
      'POST /api/v1/admission/membership': 'admitted',
      'POST /api/v1/companies/:companyId/masquerade': 'admitted',
      'GET,HEAD /api/v1/companies': 'admitted',
      'POST /api/v1/companies': 'admitted',
      'POST /api/v1/companies/:companyId/anonymisation': 'admitted',
      'POST /api/v1/companies/:companyId/csv-imports': 'admitted',
      'POST /api/v1/companies/:companyId/csv-imports/preview': 'admitted',
      'POST /api/v1/companies/:companyId/example-data': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/export': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/getting-started': 'admitted',
      'PUT /api/v1/companies/:companyId/getting-started': 'admitted',
      'PUT /api/v1/companies/:companyId/language': 'admitted',
      'PUT /api/v1/companies/:companyId/orientation': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/invitations': 'admitted',
      'DELETE /api/v1/companies/:companyId/invitations/:id': 'admitted',
      'POST /api/v1/companies/:companyId/invitations/:id/deliveries': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/members': 'admitted',
      'PUT,PATCH /api/v1/companies/:companyId/members/:userId': 'admitted',
      'DELETE /api/v1/companies/:companyId/members/:userId/resource-link': 'admitted',
      'PUT /api/v1/companies/:companyId/members/:userId/resource-link': 'admitted',
      'DELETE /api/v1/companies/:companyId/members/:userId/sessions': 'admitted',
      'PATCH /api/v1/companies/:companyId/members/:userId/status': 'admitted',
      'POST /api/v1/companies/:companyId/ownership-transfer': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/team': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/audit-events': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/planning': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/planning/archive': 'admitted',
      'GET,HEAD /api/v1/companies/:companyId/planning/events': 'admitted',
      'POST /api/v1/companies/:companyId/planning/mutations': 'admitted',
      'POST /api/v1/companies/:companyId/resources/:id/anonymisation': 'admitted',
      'GET,HEAD /api/v1/diagnostics': 'admitted',
      'POST /api/v1/installation/company': 'admitted',
      'POST /api/v1/invitations': 'admitted',
      'POST /api/v1/import': 'admitted',
      'POST /api/v1/import/preview': 'admitted',
    })
  })

  test('the removed verb-path URLs match no route, even for a signed-in Owner', async ({
    client,
    assert,
  }) => {
    const ownerUser = await User.findByOrFail('email', owner)
    const removed = [
      '/api/v1/auth/sign-up',
      '/api/v1/auth/sign-in',
      '/api/v1/auth/sign-out',
      '/api/v1/auth/request-reset',
      '/api/v1/auth/inspect-reset',
      '/api/v1/auth/reset-password',
      '/api/v1/auth/verification/inspect',
      '/api/v1/auth/verification/complete',
      '/api/v1/auth/verification/send',
      '/api/v1/auth/change-password',
      '/api/v1/auth/delete-account',
      `/api/v1/companies/${companyId}/invitations/1/resend`,
      '/api/v1/invitations/opaque-token/sign-up',
      '/api/v1/admission/request',
      `/api/v1/admission/${ownerUser.id}/approve`,
      `/api/v1/admission/${ownerUser.id}/reject`,
      `/api/v1/admission/${ownerUser.id}/revoke`,
      '/api/v1/admission/complete',
      `/api/v1/companies/${companyId}/anonymise`,
      `/api/v1/companies/${companyId}/resources/1/anonymise`,
      '/api/v1/import/apply',
    ]
    for (const path of removed) {
      const response = await signedInAs(client.post(path), ownerUser).json({}).send()
      assert.equal(response.status(), 404, path)
      assert.deepEqual(
        response.body(),
        { errors: [{ code: 'E_NOT_FOUND', message: 'Not found.' }] },
        path
      )
    }
  })

  test('a request with no session is refused on admitted and limited routes', async ({
    client,
    assert,
  }) => {
    for (const request of [
      client.visit('api.planning.show', { companyId }),
      client.visit('api.company_audit_events.index', { companyId }),
      client.visit('api.companies.index'),
      client.visit('api.admission.show'),
    ]) {
      const refused = await request.send()
      refused.assertStatus(401)
      assert.deepEqual(refused.body(), {
        errors: [{ code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' }],
      })
    }
    const unmatched = await client.get('/api/v1/no-such-route').send()
    unmatched.assertStatus(401)
    assert.deepEqual(unmatched.body(), {
      errors: [{ code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' }],
    })
  })

  test('a signed-in person without admission is refused product routes before the handler and reaches the limited ones', async ({
    client,
    assert,
  }) => {
    const user = await User.findOrFail(
      await createIdentity(waiting, { name: 'Selina Kyle', admitted: false })
    )
    const get = (request: ApiRequest) => request.loginAs(user).send()

    const refusal = 'Admission is required'
    for (const request of [
      client.visit('api.planning.show', { companyId }),
      client.visit('api.companies.index'),
      client.visit('api.company_export.show', { companyId }),
      client.visit('api.admission_requests.index'),
    ]) {
      const refused = await get(request)
      refused.assertStatus(403)
      const body = firstError(refused)
      assert.equal(body.code, 'E_ADMISSION_REQUIRED')
      assert.equal(body.message, refusal)
      assert.isObject(body.decision)
    }
    // The body is invalid; the gate answers before the handler reads it.
    const write = await signedInAs(
      client.visit('api.planning_mutations.store', { companyId }),
      user
    )
      .json({ unknown: true } as never)
      .send()
    write.assertStatus(403)
    assert.equal(firstError(write).code, 'E_ADMISSION_REQUIRED')
    assert.equal(firstError(write).message, refusal)

    for (const [request, status] of [
      [client.visit('api.admission.show'), 200],
      [client.visit('api.session.show'), 200],
      // No route has this path, so it has no name to visit.
      [client.get('/api/v1/no-such-route'), 404],
    ] as const) {
      const reached = await get(request)
      reached.assertStatus(status)
    }
    const requested = await signedInAs(client.visit('api.admission_requests.store'), user).send()
    requested.assertStatus(200)
    // The remaining limited route passes the gate; its handler then answers for a person with no
    // active view-as session. Admission decisions and starting view-as stay behind the admitted gate.
    const ownerRow = await db.from('users').where('email', owner).firstOrFail()
    const ownerId = String(ownerRow.id)
    for (const request of [
      signedInAs(client.visit('api.admission_decisions.store', { userId: ownerId }), user).json({
        decision: 'approve',
      }),
      signedInAs(client.visit('api.admission_decisions.store', { userId: ownerId }), user).json({
        decision: 'reject',
      }),
      signedInAs(client.visit('api.masquerade.store', { companyId }), user).json({
        userId: ownerId,
      } as never),
    ]) {
      const refused = await request.send()
      refused.assertStatus(403)
      assert.equal(firstError(refused).code, 'E_ADMISSION_REQUIRED')
    }
    const stopped = await signedInAs(client.visit('api.masquerade.destroy'), user).send()
    assert.notEqual(stopped.status(), 401)
    assert.notEqual(firstError(stopped).code, 'E_ADMISSION_REQUIRED')
  })

  test('a session that lost its registry handle is refused', async ({ client, assert }) => {
    const { cookieHeader } = await signInThroughRoute(client, owner)
    const allowed = await client.visit('api.companies.index').header('cookie', cookieHeader).send()
    allowed.assertStatus(200)
    const session = await db.from('adonis_sessions').firstOrFail()
    const data = String(session.data)
    assert.include(data, 'accountKitSession')
    await db
      .from('adonis_sessions')
      .where('id', session.id)
      .update({ data: data.replace('accountKitSession', 'retiredSessionHandle') })
    for (const request of [
      client.visit('api.companies.index'),
      client.visit('api.admission.show'),
    ]) {
      const refused = await request.header('cookie', cookieHeader).send()
      refused.assertStatus(401)
      assert.deepEqual(refused.body(), {
        errors: [{ code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' }],
      })
    }
    // The view-as status reads such a session as signed out.
    const status = await client.visit('api.masquerade.show').header('cookie', cookieHeader).send()
    status.assertStatus(200)
    assert.deepEqual(status.body(), { data: { active: false, masqueradeToken: null } })
  })
})
