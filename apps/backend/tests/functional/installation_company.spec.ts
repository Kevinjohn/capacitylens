import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { InstallationCompanyService } from '#services/installation_company_service'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import {
  createFixtureCompanyForOwner,
  seedDataOwner,
  signedInAs,
} from '#tests/helpers/authenticated_data_fixture'

const installationCompany = new InstallationCompanyService()

test.group('installation company', (group) => {
  group.setup(() => freshDatabase())

  test('an installation without a company has none to name', async ({ assert }) => {
    await resetState(false)
    assert.isTrue(await installationCompany.hasNoCompany())
    assert.isFalse(await installationCompany.hasMultipleCompanies())
    assert.isNull(await installationCompany.getInstallationCompanyId())
  })

  test('a single company is the installation company', async ({ assert }) => {
    await resetState('single')
    const [company] = await db.from('companies').select('id')
    assert.isFalse(await installationCompany.hasNoCompany())
    assert.isFalse(await installationCompany.hasMultipleCompanies())
    assert.equal(await installationCompany.getInstallationCompanyId(), String(company.id))
  })

  test('a second company is refused with one code', async ({ assert }) => {
    await resetState(true)
    assert.isFalse(await installationCompany.hasNoCompany())
    assert.isTrue(await installationCompany.hasMultipleCompanies())
    try {
      await installationCompany.getInstallationCompanyId()
      assert.fail('Expected the second company to be refused')
    } catch (error) {
      assert.include(error, {
        status: 409,
        code: 'E_MULTIPLE_COMPANIES',
        message:
          'This installation has more than one company, so you cannot choose one to join. Ask an Owner or Admin to invite you at a different email address.',
      })
    }
  })

  test('lists every active company in a multi-company directory sorted by name', async ({
    client,
    assert,
  }) => {
    const owner = await seedDataOwner(false)
    const wayneId = await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')
    const starkId = await createFixtureCompanyForOwner(owner.id, 'Stark Industries')
    const directory = await signedInAs(client.visit('api.companies.index'), owner).send()
    directory.assertStatus(200)
    assert.deepEqual(
      directory.body().data.map((entry: { id: string; name: string; role: string }) => ({
        id: entry.id,
        name: entry.name,
        role: entry.role,
      })),
      [
        { id: starkId, name: 'Stark Industries', role: 'owner' },
        { id: wayneId, name: 'Wayne Enterprises', role: 'owner' },
      ]
    )
  })
})
