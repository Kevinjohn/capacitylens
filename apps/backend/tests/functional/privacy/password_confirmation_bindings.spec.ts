import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { buildCompanyExport } from '#services/export/company_export'
import { readState } from '#tests/helpers/state_fixture'
import {
  withSessionCookie,
  resetAuthenticatedData,
} from '#tests/helpers/authenticated_data_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { createIdentity, fixturePassword, signInThroughRoute } from '#tests/helpers/identities'
import { readPlanningRevision } from '#tests/helpers/data/planning_revision'
import { companyId } from '#tests/helpers/privacy/password_confirmation'
import { importIntent } from '#tests/helpers/data/import_intent'

test.group('password confirmation bindings', (group) => {
  group.setup(() => freshDatabase())

  test('a successor Owner cannot spend the previous Owner proof over HTTP', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie, userId } = await resetAuthenticatedData(client)
    const before = await readState(companyId, true)
    const baseRevision = await readPlanningRevision()
    const document = buildCompanyExport(before, { companyId, completeness: 'full' })
    document.data.companies[0]!.name += ' by Lex'
    const issue = async (action: string, intent: unknown) => {
      const response = await withSessionCookie(
        client.visit('api.password_confirmations.store'),
        cookie
      )
        // The helper takes any action and intent, including ones the server refuses.
        .json({ action, companyId, intent, password: fixturePassword } as never)
        .send()
      response.assertStatus(200)
      return (response.body().data as { confirmationId: string }).confirmationId
    }
    const anonymiseProof = await issue('anonymise', {})
    const importProof = await issue('import', await importIntent(baseRevision, document))
    const languageProof = await issue('change-language', { language: 'en' })

    const successorEmail = `clark.kent.${Date.now()}@wayne.example`
    const successor = await createIdentity(successorEmail, { name: 'Clark Kent' })
    await db
      .from('memberships')
      .where({ scope_id: companyId, user_id: userId })
      .update({ role: 'admin' })
    await MembershipFactory.merge({ scopeId: companyId, userId: successor }).create()
    const { cookie: successorCookie } = await signInThroughRoute(client, successorEmail)
    const auditBefore = await db.from('audit_entries').where('company_id', companyId)

    const anonymise = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      successorCookie
    )
      .json({ confirmationId: anonymiseProof })
      .send()
    anonymise.assertStatus(403)
    assert.deepEqual(anonymise.body(), {
      errors: [{ code: 'E_PASSWORD_CONFIRMATION_REQUIRED', message: 'Confirm this action again.' }],
    })
    const imported = await withSessionCookie(client.visit('api.imports.store'), successorCookie)
      .json({ companyId, document, baseRevision, confirmationId: importProof })
      .send()
    imported.assertStatus(403)
    assert.deepEqual(imported.body(), {
      errors: [{ code: 'E_PASSWORD_CONFIRMATION_REQUIRED', message: 'Confirm this action again.' }],
    })
    const language = await withSessionCookie(
      client.visit('api.company_language.update', { companyId }),
      successorCookie
    )
      .json({ language: 'en', confirmationId: languageProof })
      .send()
    language.assertStatus(403)
    assert.deepEqual(language.body(), {
      errors: [{ code: 'E_PASSWORD_CONFIRMATION_REQUIRED', message: 'Confirm this action again.' }],
    })

    assert.deepEqual(await readState(companyId, true), before)
    assert.equal(await readPlanningRevision(), baseRevision)
    await dbAssert.assertHas('audit_entries', { company_id: companyId }, auditBefore.length)
    await dbAssert.assertHas('password_confirmations', { id: anonymiseProof, consumed_at: null }, 1)
    await dbAssert.assertHas('password_confirmations', { id: importProof, consumed_at: null }, 1)
    await dbAssert.assertHas('password_confirmations', { id: languageProof, consumed_at: null }, 1)
  })

  test('a proof issued for one protected action cannot authorize another route', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { cookie } = await resetAuthenticatedData(client)
    const before = await readState(companyId, true)
    const baseRevision = await readPlanningRevision()
    const document = buildCompanyExport(before, { companyId, completeness: 'full' })
    const response = await withSessionCookie(
      client.visit('api.password_confirmations.store'),
      cookie
    )
      .json({
        action: 'import',
        companyId,
        intent: await importIntent(baseRevision, document),
        password: fixturePassword,
      })
      .send()
    response.assertStatus(200)
    const importProof = (response.body().data as { confirmationId: string }).confirmationId
    const anonymise = await withSessionCookie(
      client.visit('api.company_anonymisations.store', { companyId }),
      cookie
    )
      .json({ confirmationId: importProof })
      .send()
    anonymise.assertStatus(403)
    assert.deepEqual(anonymise.body(), {
      errors: [{ code: 'E_PASSWORD_CONFIRMATION_REQUIRED', message: 'Confirm this action again.' }],
    })
    assert.deepEqual(await readState(companyId, true), before)
    assert.equal(await readPlanningRevision(), baseRevision)
    await dbAssert.assertHas('password_confirmations', { id: importProof, consumed_at: null })
  })
})
