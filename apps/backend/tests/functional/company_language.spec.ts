import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient } from '@japa/api-client'
import type { SupportedLanguage } from '@capacitylens/shared/types/entities'
import {
  withSessionCookie,
  resetAuthenticatedData,
} from '#tests/helpers/authenticated_data_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState } from '#tests/helpers/state_fixture'
import { readPlanningRevision } from '#tests/helpers/data/planning_revision'
import { createIdentity, fixturePassword, signInThroughRoute } from '#tests/helpers/identities'
import { MembershipFactory } from '#database/factories/membership_factory'

const companyId = 'a-studio'

test.group('company language update', (group) => {
  async function issueLanguageProof(
    client: ApiClient,
    cookie: string,
    language: SupportedLanguage = 'en',
    targetCompanyId = companyId
  ) {
    const issued = await withSessionCookie(client.visit('api.password_confirmations.store'), cookie)
      .json({
        action: 'change-language',
        companyId: targetCompanyId,
        intent: { language },
        password: fixturePassword,
      })
      .send()
    issued.assertStatus(200)
    return (issued.body().data as { confirmationId: string }).confirmationId
  }

  group.setup(() => freshDatabase())

  test('requires Owner password proof, updates language, audits, advances revision, and refuses replay', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client, true)
    await db.from('companies').where('id', companyId).update({ language: null })
    const beforeRevision = await readPlanningRevision(companyId)
    await dbAssert.assertMissing('audit_events', {
      scope_id: companyId,
      action: 'company.language.update',
    })

    // Missing proof is refused with 403 and leaves company and revision unchanged.
    const missing = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      cookie
    )
      .json({ language: 'en', confirmationId: '' })
      .send()
    missing.assertStatus(403)
    assert.deepEqual(missing.body(), {
      errors: [{ code: 'E_PASSWORD_CONFIRMATION_REQUIRED', message: 'Confirm this action again.' }],
    })
    assert.equal(await readPlanningRevision(companyId), beforeRevision)

    // Unsupported language is rejected with 422.
    const unsupported = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      cookie
    )
      .json({ language: 'xx-unsupported', confirmationId: 'anything' } as never)
      .send()
    unsupported.assertStatus(422)

    // Wrong password cannot obtain a proof.
    const wrongPassword = await withSessionCookie(
      client.visit('api.password_confirmations.store'),
      cookie
    )
      .json({
        action: 'change-language',
        companyId,
        intent: { language: 'en' },
        password: 'wrong-password',
      })
      .send()
    wrongPassword.assertStatus(403)

    // Valid Owner proof succeeds once, writes audit, and advances revision.
    const confirmationId = await issueLanguageProof(client, cookie, 'en')
    const updated = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      cookie
    )
      .json({ language: 'en', confirmationId })
      .send()
    updated.assertStatus(204)

    const state = await readState(companyId, true)
    assert.equal(state.companies[0]?.language, 'en')
    assert.equal(await readPlanningRevision(companyId), beforeRevision + 1)
    await dbAssert.assertHas(
      'audit_events',
      {
        scope_id: companyId,
        action: 'company.language.update',
        subject_type: 'companies',
        subject_id: companyId,
        metadata: JSON.stringify({
          operation: 'company.language.update',
          changedFields: ['language'],
        }),
      },
      1
    )

    // Replaying the spent confirmation is refused.
    const replay = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      cookie
    )
      .json({ language: 'en', confirmationId })
      .send()
    replay.assertStatus(403)
    assert.equal(await readPlanningRevision(companyId), beforeRevision + 1)
    await dbAssert.assertHas(
      'audit_events',
      { scope_id: companyId, action: 'company.language.update' },
      1
    )
  })

  test('non-Owners cannot confirm or spend a language change proof', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie: ownerCookie, userId: ownerId } = await resetAuthenticatedData(client, true)
    await db.from('companies').where('id', companyId).update({ language: null })
    const ownerProof = await issueLanguageProof(client, ownerCookie, 'en')

    for (const role of ['admin', 'editor', 'viewer'] as const) {
      const email = `${role}.language.${Date.now()}@wayne.example`
      const memberId = await createIdentity(email, { name: `${role} member` })
      await MembershipFactory.merge({ scopeId: companyId, userId: memberId, role }).create()
      const { cookie } = await signInThroughRoute(client, email)

      const confirm = await withSessionCookie(
        client.visit('api.password_confirmations.store'),
        cookie
      )
        .json({
          action: 'change-language',
          companyId,
          intent: { language: 'en' },
          password: fixturePassword,
        })
        .send()
      confirm.assertStatus(403)

      const spend = await withSessionCookie(
        client.visit('api.company_language.update', { companyId }),
        cookie
      )
        .json({ language: 'en', confirmationId: ownerProof })
        .send()
      spend.assertStatus(403)
    }

    // Demoting the Owner who issued the proof prevents spending it.
    await db
      .from('memberships')
      .where({ scope_id: companyId, user_id: ownerId })
      .update({ role: 'admin' })
    const demoted = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      ownerCookie
    )
      .json({ language: 'en', confirmationId: ownerProof })
      .send()
    demoted.assertStatus(403)
    const state = await readState(companyId, true)
    assert.isNull(state.companies[0]?.language)
    await dbAssert.assertHas('password_confirmations', { id: ownerProof, consumed_at: null }, 1)
  })

  test('refuses cross-company proofs, cross-action proofs, and rolls back on audit failure', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client, true)
    await db.from('companies').where('id', companyId).update({ language: null })
    await db.from('companies').where('id', 'a-loft').update({ language: null })

    // A proof issued for anonymise cannot authorise a language update.
    const anonymiseProofResponse = await withSessionCookie(
      client.visit('api.password_confirmations.store'),
      cookie
    )
      .json({ action: 'anonymise', companyId, intent: {}, password: fixturePassword })
      .send()
    anonymiseProofResponse.assertStatus(200)
    const anonymiseProof = (anonymiseProofResponse.body().data as { confirmationId: string })
      .confirmationId
    const crossAction = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      cookie
    )
      .json({ language: 'en', confirmationId: anonymiseProof })
      .send()
    crossAction.assertStatus(403)
    await dbAssert.assertHas('password_confirmations', { id: anonymiseProof, consumed_at: null }, 1)

    // A proof issued for a-studio cannot mutate a-loft.
    const confirmationId = await issueLanguageProof(client, cookie, 'en', companyId)
    const crossCompany = await withSessionCookie(
      client.visit('api.company_language.update', { companyId: 'a-loft' }),
      cookie
    )
      .json({ language: 'en', confirmationId })
      .send()
    crossCompany.assertStatus(403)
    const loftState = await readState('a-loft', true)
    assert.isNull(loftState.companies[0]?.language)

    // A failed audit write rolls back the language update and leaves the proof usable.
    const beforeRevision = await readPlanningRevision(companyId)
    await db.rawQuery(`CREATE TRIGGER fail_language_audit BEFORE INSERT ON audit_events
      WHEN NEW.action = 'company.language.update' BEGIN SELECT RAISE(ABORT, 'injected failure'); END`)
    try {
      const failed = await withSessionCookie(
        client.visit('api.company_language.update', { companyId }),
        cookie
      )
        .json({ language: 'en', confirmationId })
        .send()
      failed.assertStatus(500)
    } finally {
      await db.rawQuery('DROP TRIGGER fail_language_audit')
    }
    const rolledBack = await readState(companyId, true)
    assert.isNull(rolledBack.companies[0]?.language)
    assert.equal(await readPlanningRevision(companyId), beforeRevision)
    await dbAssert.assertHas('password_confirmations', { id: confirmationId, consumed_at: null }, 1)

    // Retrying with the unconsumed proof succeeds.
    const retried = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      cookie
    )
      .json({ language: 'en', confirmationId })
      .send()
    retried.assertStatus(204)
    const finalState = await readState(companyId, true)
    assert.equal(finalState.companies[0]?.language, 'en')
    assert.equal(await readPlanningRevision(companyId), beforeRevision + 1)
  })

  test('refuses password confirmation and language update while viewing as another member', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client, true)
    await db.from('companies').where('id', companyId).update({ language: null })
    const viewerEmail = `viewer.masquerade.${Date.now()}@wayne.example`
    const viewerId = await createIdentity(viewerEmail, { name: 'Viewer Target' })
    await MembershipFactory.merge({ scopeId: companyId, userId: viewerId, role: 'viewer' }).create()

    // Obtain a valid Owner proof before entering view-as mode.
    const confirmationId = await issueLanguageProof(client, cookie, 'en')

    // Start viewing as the viewer.
    const tokenReply = await withSessionCookie(client.visit('api.masquerade.show'), cookie).send()
    tokenReply.assertStatus(200)
    const masqueradeToken = (tokenReply.body().data as { masqueradeToken: string }).masqueradeToken
    const started = await client
      .visit('api.masquerade.store', { companyId })
      .setup((prepared) => {
        prepared.withCookie('adonis-session', cookie)
      })
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', masqueradeToken)
      .json({ targetUserId: viewerId })
      .send()
    started.assertStatus(200)
    const activeToken = (started.body().data as { masqueradeToken: string }).masqueradeToken

    // Issuing a new language proof while masquerading is refused.
    const issueWhileViewing = await client
      .visit('api.password_confirmations.store')
      .setup((prepared) => {
        prepared.withCookie('adonis-session', cookie)
      })
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', activeToken)
      .json({
        action: 'change-language',
        companyId,
        intent: { language: 'en' },
        password: fixturePassword,
      })
      .send()
    issueWhileViewing.assertStatus(403)

    // Spending the previously issued proof while masquerading is also refused.
    const updateWhileViewing = await client
      .visit('api.company_language.update', { companyId })
      .setup((prepared) => {
        prepared.withCookie('adonis-session', cookie)
      })
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', activeToken)
      .json({ language: 'en', confirmationId })
      .send()
    updateWhileViewing.assertStatus(403)

    const state = await readState(companyId, true)
    assert.isNull(state.companies[0]?.language)
    await dbAssert.assertHas('password_confirmations', { id: confirmationId, consumed_at: null }, 1)
  })
})
