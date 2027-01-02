import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import { SimpleSpreadsheetWriter } from '@kevinjohn/adonisjs-simple-spreadsheet'
import { xlsxDriver } from '@kevinjohn/adonisjs-simple-spreadsheet/xlsx'
import {
  buildCsvTemplate,
  CSV_IMPORT_ENTITIES,
  CSV_MAX_BYTES,
  CSV_MAX_ROWS,
  type CsvImportEntity,
} from '@capacitylens/shared/data/csvImport'
import {
  createFixtureCompanyForOwner,
  seedDataOwner,
  signedInAs,
} from '#tests/helpers/authenticated_data_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { firstError } from '#tests/helpers/http_errors'
import { readPlanningRevision } from '#tests/helpers/data/planning_revision'
import { readState } from '#tests/helpers/state_fixture'
import Client from '#models/client'
import Discipline from '#models/discipline'
import type User from '#models/user'

const companyId = 'a-csv-studio'

test.group('csv import', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await db.from('rate_limits').delete()
    await db.from('audit_events').delete()
  })

  async function setupCompany(role: 'viewer' | 'editor' | 'admin' | 'owner' = 'owner') {
    const user = await seedDataOwner(false)
    await createFixtureCompanyForOwner(user.id, 'Metropolis Studio', companyId)
    if (role !== 'owner') {
      await db.from('memberships').where({ user_id: user.id, scope_id: companyId }).update({ role })
    }
    return user
  }

  async function previewCsv(client: ApiClient, user: User, entity: CsvImportEntity, csv: string) {
    const response = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity, csv })
      .send()
    response.assertStatus(200)
    return response.body().data
  }

  test('imports the downloadable starter templates in order', async ({ client, assert }) => {
    const user = await setupCompany()
    for (const entity of CSV_IMPORT_ENTITIES) {
      const csv = buildCsvTemplate(entity).content
      const preview = await previewCsv(client, user, entity, csv)
      assert.deepEqual(preview.ignoredHeaders, [], entity)
      assert.deepEqual(
        preview.counts,
        {
          create: 2,
          skip: 0,
          error: 0,
          disciplines: entity === 'people' ? 2 : 0,
        },
        entity
      )

      const applied = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
        .json({ entity, csv, baseRevision: preview.baseRevision })
        .send()
      applied.assertStatus(200)
      assert.include(applied.body().data, { created: 2, skipped: 0, changed: true }, entity)
    }

    const state = await readState(companyId, true)
    assert.sameMembers(
      state.resources.map((person) => person.name),
      ['Clark Kent', 'Diana Prince']
    )
    const clients = new Map(state.clients.map((row) => [row.id, row.name]))
    assert.deepEqual(
      Object.fromEntries(state.projects.map((row) => [row.name, clients.get(row.clientId)])),
      { 'Gotham Portal': 'Wayne Enterprises', 'Metropolis Rebrand': 'Daily Planet' }
    )
  })

  test('previews and atomically imports people with defaults, aliases and disciplines', async ({
    client,
    assert,
    db: rows,
  }) => {
    const user = await setupCompany('editor')
    const csv = [
      '\uFEFFFull Name,Role,Employment,Hours,Days,Team,Color,Extra Column',
      '"Kent, Clark",Senior Designer,permanent,8,Mon;Tue;Wed;Thu;Fri,Design,#2d75da,ignored',
      'Diana Prince,Lead Developer,freelancer,7.5,Mon;Tue;Wed;Thu,Development,,ignored',
      'Diana Prince,Duplicate Row,permanent,8,Mon;Tue,Development,,ignored',
    ].join('\r\n')

    const preview = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'people', csv })
      .send()
    preview.assertStatus(200)
    const previewData = preview.body().data
    assert.equal(previewData.entity, 'people')
    assert.equal(previewData.totalRows, 3)
    assert.deepEqual(previewData.counts, { create: 2, skip: 1, error: 0, disciplines: 2 })
    assert.deepEqual(previewData.ignoredHeaders, ['Hours', 'Extra Column'])
    assert.equal(previewData.rows[2].outcome, 'skip')
    assert.include(previewData.rows[2].reason, 'Duplicate name')

    const applied = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
      .json({ entity: 'people', csv, baseRevision: previewData.baseRevision })
      .send()
    applied.assertStatus(200)
    const appliedData = applied.body().data
    assert.equal(appliedData.created, 2)
    assert.equal(appliedData.skipped, 1)
    assert.equal(appliedData.disciplinesCreated, 2)
    assert.equal(appliedData.changed, true)
    assert.isAbove(appliedData.revision, previewData.baseRevision)

    const state = await readState(companyId, true)
    assert.equal(state.disciplines.length, 2)
    assert.equal(state.resources.length, 2)
    const clark = state.resources.find((row) => row.name === 'Kent, Clark')
    assert.exists(clark)
    assert.equal(clark?.jobTitle, 'Senior Designer')
    assert.equal(clark?.workingHoursPerDay, 8)
    assert.deepEqual(clark?.workingDays, [1, 2, 3, 4, 5])
    assert.equal(clark?.color, '#2d75da')

    const diana = state.resources.find((row) => row.name === 'Diana Prince')
    assert.exists(diana)
    assert.equal(diana?.employmentType, 'freelancer')
    // The Hours column is ignored: every person has a standard full day.
    assert.equal(diana?.workingHoursPerDay, 8)
    assert.deepEqual(diana?.workingDays, [1, 2, 3, 4])

    // Re-importing the exact same CSV skips every row without bumping the revision.
    const repeatPreview = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'people', csv })
      .send()
    repeatPreview.assertStatus(200)
    assert.deepEqual(repeatPreview.body().data.counts, {
      create: 0,
      skip: 3,
      error: 0,
      disciplines: 0,
    })

    const repeatApply = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
      .json({ entity: 'people', csv, baseRevision: repeatPreview.body().data.baseRevision })
      .send()
    repeatApply.assertStatus(200)
    assert.equal(repeatApply.body().data.changed, false)
    assert.equal(repeatApply.body().data.revision, appliedData.revision)

    await rows.assertHas('audit_events', {
      scope_id: companyId,
      action: 'import.csv_applied',
    })
  })

  test('imports clients and then projects linked to those clients', async ({ client, assert }) => {
    const user = await setupCompany('admin')
    const clientsCsv = [
      'name,colour',
      'Wayne Enterprises,#2d75da',
      'Internal,#e65621',
      'Daily Planet,',
    ].join('\n')

    const clientPreview = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'clients', csv: clientsCsv })
      .send()
    clientPreview.assertStatus(200)
    assert.deepEqual(clientPreview.body().data.counts, {
      create: 2,
      skip: 1,
      error: 0,
      disciplines: 0,
    })

    const clientApply = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
      .json({
        entity: 'clients',
        csv: clientsCsv,
        baseRevision: clientPreview.body().data.baseRevision,
      })
      .send()
    clientApply.assertStatus(200)
    assert.equal(clientApply.body().data.created, 2)

    const projectsCsv = [
      'name,client,colour',
      'Gotham Portal,Wayne Enterprises,#5c34d4',
      'Front Page Redesign,Daily Planet,',
      'Studio Website,Internal,',
    ].join('\n')

    const projectPreview = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'projects', csv: projectsCsv })
      .send()
    projectPreview.assertStatus(200)
    assert.deepEqual(projectPreview.body().data.counts, {
      create: 3,
      skip: 0,
      error: 0,
      disciplines: 0,
    })

    const projectApply = await signedInAs(
      client.visit('api.csv_imports.store', { companyId }),
      user
    )
      .json({
        entity: 'projects',
        csv: projectsCsv,
        baseRevision: projectPreview.body().data.baseRevision,
      })
      .send()
    projectApply.assertStatus(200)
    assert.equal(projectApply.body().data.created, 3)

    const state = await readState(companyId, true)
    assert.equal(state.projects.length, 3)
    const studio = state.projects.find((row) => row.name === 'Studio Website')
    assert.equal(studio?.clientId, state.clients.find((row) => row.builtin === true)?.id)
    const gotham = state.projects.find((row) => row.name === 'Gotham Portal')
    const wayne = state.clients.find((row) => row.name === 'Wayne Enterprises')
    assert.equal(gotham?.clientId, wayne?.id)
  })

  test('reports row-level validation errors and refuses apply atomically while errors remain', async ({
    client,
    assert,
  }) => {
    const user = await setupCompany('owner')
    const csv = [
      'name,job_title,working_days,colour',
      'Valid Person,Designer,Mon;Tue,#2d75da',
      '=SUM(A1:A2),Formula Attack,Mon;Tue,#2d75da',
      'Bad Days,Engineer,5,#2d75da',
      'Bad Colour,Engineer,Mon;Tue,#123456',
    ].join('\n')

    const preview = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'people', csv })
      .send()
    preview.assertStatus(200)
    const data = preview.body().data
    assert.deepEqual(data.counts, { create: 1, skip: 0, error: 3, disciplines: 0 })
    assert.include(data.rows[1].reason, 'spreadsheet formula')
    assert.include(data.rows[2].reason, 'working_days')
    assert.include(data.rows[3].reason, 'preset hex colour')

    const apply = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
      .json({ entity: 'people', csv, baseRevision: data.baseRevision })
      .send()
    apply.assertStatus(400)
    assert.equal(firstError(apply).code, 'E_INVALID_IMPORT')

    // Nothing was written because the file still had errors.
    const state = await readState(companyId, true)
    assert.equal(state.resources.length, 0)
  })

  test('refuses malformed CSV, missing headers, oversized row count and stale revision', async ({
    client,
    assert,
  }) => {
    const user = await setupCompany('owner')

    const malformed = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'clients', csv: 'name\n"unclosed' })
      .send()
    malformed.assertStatus(400)
    assert.equal(firstError(malformed).code, 'E_INVALID_IMPORT')

    const missingClientCol = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'projects', csv: 'name\nPortal' })
      .send()
    missingClientCol.assertStatus(400)
    assert.include(firstError(missingClientCol).message, 'client')

    const tooManyRows = [
      'name',
      ...Array.from({ length: CSV_MAX_ROWS + 1 }, (_, i) => `Client ${i}`),
    ].join('\n')
    const bounded = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .json({ entity: 'clients', csv: tooManyRows })
      .send()
    bounded.assertStatus(400)
    assert.equal(firstError(bounded).code, 'E_INVALID_IMPORT')

    const currentRevision = await readPlanningRevision(companyId)
    const stale = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
      .json({
        entity: 'clients',
        csv: 'name\nAcme Studio',
        baseRevision: currentRevision + 5,
      })
      .send()
    stale.assertStatus(409)
    assert.equal(firstError(stale).code, 'E_IMPORT_SNAPSHOT_STALE')
  })

  test('refuses Viewers and prevents non-Owners from probing private client real names', async ({
    client,
    assert,
    db: rows,
  }) => {
    const viewer = await setupCompany('viewer')
    const denied = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'clients', csv: 'name\nLexCorp' })
      .send()
    denied.assertStatus(403)

    // Promote to Editor and create a private client whose real name Editors must never discover.
    await db
      .from('memberships')
      .where({ user_id: viewer.id, scope_id: companyId })
      .update({ role: 'editor' })
    const now = new Date().toISOString()
    await Client.create({
      id: 'private-client-1',
      companyId,
      name: 'Secret Wayne Labs',
      color: '#2d75da',
      isPrivate: true,
      codeName: 'Project Owl',
      builtin: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
    })

    // Previewing a clients CSV with the private real name must NOT report "Already exists".
    const clientProbe = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'clients', csv: 'name\nSecret Wayne Labs' })
      .send()
    clientProbe.assertStatus(200)
    assert.equal(clientProbe.body().data.rows[0].outcome, 'create')

    // Previewing a projects CSV naming the private real name must NOT resolve that private client.
    const projectProbe = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'projects', csv: 'name,client\nNew Work,Secret Wayne Labs' })
      .send()
    projectProbe.assertStatus(200)
    assert.equal(projectProbe.body().data.rows[0].outcome, 'error')
    assert.include(projectProbe.body().data.rows[0].reason, 'was not found')

    // The code name Editors see does match, and the replies carry only that name.
    const codeNameClient = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'clients', csv: 'name\nProject Owl' })
      .send()
    codeNameClient.assertStatus(200)
    assert.equal(codeNameClient.body().data.rows[0].outcome, 'skip')
    const codeNameProject = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'projects', csv: 'name,client\nNew Work,Project Owl' })
      .send()
    codeNameProject.assertStatus(200)
    assert.equal(codeNameProject.body().data.rows[0].outcome, 'create')
    assert.equal(codeNameProject.body().data.rows[0].label, 'New Work ("Project Owl")')

    // Archived public clients cannot accept new imported projects.
    await Client.create({
      id: 'archived-client-1',
      companyId,
      name: 'Retired Co',
      color: '#3ace6b',
      isPrivate: null,
      codeName: null,
      builtin: null,
      archivedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    const archivedProbe = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'projects', csv: 'name,client\nLegacy,Retired Co' })
      .send()
    archivedProbe.assertStatus(200)
    assert.equal(archivedProbe.body().data.rows[0].outcome, 'error')
    assert.include(archivedProbe.body().data.rows[0].reason, 'archived')

    await rows.assertCount('projects', 0)
  })

  test('refuses names the edit forms would refuse to save', async ({ client, assert }) => {
    const user = await setupCompany('editor')

    const people = await previewCsv(
      client,
      user,
      'people',
      'name,job_title,discipline\nQ,Designer,\nAda Vale,Designer,#1\nR&D,Q,UX'
    )
    assert.deepEqual(
      people.rows.map((row: { reason: string | null }) => row.reason),
      [
        'Column "name" needs at least 2 letters or numbers.',
        'Column "discipline" needs at least 2 letters or numbers.',
        // A short job title is allowed.
        null,
      ]
    )

    const clients = await previewCsv(client, user, 'clients', 'name\nQ.')
    assert.equal(clients.rows[0].reason, 'Column "name" needs at least 2 letters or numbers.')

    const projects = await previewCsv(client, user, 'projects', 'name,client\nQ,Internal')
    assert.equal(projects.rows[0].reason, 'Column "name" needs at least 2 letters or numbers.')
  })

  test('refuses rows naming a client or discipline that several records share', async ({
    client,
    assert,
  }) => {
    const user = await setupCompany('editor')
    const timestamps = { createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    const baseClient = {
      companyId,
      color: '#2d75da',
      isPrivate: null,
      codeName: null,
      builtin: null,
      archivedAt: null,
      ...timestamps,
    }
    await Client.createMany([
      { ...baseClient, id: 'public-owl', name: 'Owl' },
      {
        ...baseClient,
        id: 'private-owl',
        name: 'Secret Wayne Labs',
        isPrivate: true,
        codeName: 'Owl',
      },
      // An archived namesake does not make the active client ambiguous.
      { ...baseClient, id: 'old-planet', name: 'Daily Planet', archivedAt: timestamps.createdAt },
      { ...baseClient, id: 'planet', name: 'Daily Planet' },
    ])
    await Discipline.createMany(
      ['Design', 'design', 'Strategy'].map((name, sortOrder) => ({
        id: `discipline-${sortOrder}`,
        companyId,
        name,
        color: '#2d75da',
        sortOrder,
        ...timestamps,
      }))
    )

    const projectsCsv = 'name,client\nPortal,Owl\nFront Page,Daily Planet'
    const projects = await previewCsv(client, user, 'projects', projectsCsv)
    assert.deepEqual(projects.rows, [
      {
        rowNumber: 2,
        label: 'Portal',
        outcome: 'error',
        reason:
          'More than one active client is called "Owl". Rename one before importing projects.',
      },
      { rowNumber: 3, label: 'Front Page (Daily Planet)', outcome: 'create', reason: null },
    ])
    assert.notInclude(JSON.stringify(projects), 'Secret Wayne Labs')

    // The Owner sees the private client's real name, so only one client is called Owl.
    await db
      .from('memberships')
      .where({ user_id: user.id, scope_id: companyId })
      .update({ role: 'owner' })
    const ownerProjects = await previewCsv(client, user, 'projects', projectsCsv)
    assert.equal(ownerProjects.counts.create, 2)

    const people = await previewCsv(
      client,
      user,
      'people',
      'name,discipline\nClark Kent,Design\nDiana Prince,Strategy\nBarry Allen,'
    )
    assert.deepEqual(
      people.rows.map((row: { reason: string | null }) => row.reason),
      ['More than one discipline is called "Design". Rename one before importing.', null, null]
    )
  })

  test('refuses a file when an unquoted comma pushed a row past the header', async ({
    client,
    assert,
  }) => {
    const user = await setupCompany('editor')
    // The extra cell is empty, but the unquoted comma still shifted the discipline.
    const csv = 'name,job_title,discipline\nAlex Smith,Director, Operations,'
    const visit = () =>
      signedInAs(client.visit('api.csv_import_previews.store', { companyId }), user)
    const responses = [
      await visit().json({ entity: 'people', csv }).send(),
      await visit()
        .field('entity', 'people')
        .file('file', Buffer.from(csv), { filename: 'people.csv', contentType: 'text/csv' })
        .send(),
    ]
    for (const response of responses) {
      response.assertStatus(400)
      assert.equal(firstError(response).code, 'E_INVALID_IMPORT')
      assert.include(firstError(response).message, 'Row 2 has more columns than the header row')
    }
  })

  test('ignores blank rows with quoted cells and keeps the line numbers of the rest', async ({
    client,
    assert,
  }) => {
    const user = await setupCompany('editor')
    const csv = '"name","notes"\n"","",""\n"Kara Zor-El","two\nlines"\n"",""\n"Lois, Lane","="\n'
    const data = await previewCsv(client, user, 'people', csv)
    assert.deepEqual(
      data.rows.map((row: { rowNumber: number; outcome: string }) => [row.rowNumber, row.outcome]),
      [
        [3, 'create'],
        [6, 'create'],
      ]
    )
  })

  test('skips existing people and clients before checking their other columns', async ({
    client,
    assert,
  }) => {
    const user = await setupCompany('editor')
    const existing = { people: 'name\nAda Lovelace', clients: 'name\nWayne Enterprises' } as const
    for (const entity of ['people', 'clients'] as const) {
      const { baseRevision } = await previewCsv(client, user, entity, existing[entity])
      const applied = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
        .json({ entity, csv: existing[entity], baseRevision })
        .send()
      applied.assertStatus(200)
    }

    const people = await previewCsv(
      client,
      user,
      'people',
      [
        'name,job_title,employment_type,engagement,working_days,discipline,colour',
        'Ada Lovelace,-,-,-,-,-,-',
        'Bob Kane,-,,,,,',
        'Cat Grant,,,,,=1+1,',
        'Dan Turpin,Officer,,,,,',
      ].join('\n')
    )
    assert.deepEqual(
      people.rows.map((row: { outcome: string }) => row.outcome),
      ['skip', 'error', 'error', 'create']
    )
    assert.include(people.rows[1].reason, '"job_title" looks like a spreadsheet formula')
    assert.include(people.rows[2].reason, '"discipline" looks like a spreadsheet formula')

    const clients = await previewCsv(
      client,
      user,
      'clients',
      'name,colour\nWayne Enterprises,-\nDaily Planet,-'
    )
    assert.deepEqual(
      clients.rows.map((row: { outcome: string }) => row.outcome),
      ['skip', 'error']
    )
  })

  test('previews and atomically imports .xlsx workbooks via guarded multipart uploads', async ({
    client,
    assert,
    db: rows,
  }) => {
    const user = await setupCompany('editor')
    const buildWorkbook = async (headers: string[], dataRows: Array<Record<string, string>>) => {
      const writer = SimpleSpreadsheetWriter.toMemory({
        driver: xlsxDriver(),
        formulaHandling: 'allow',
      })
      await writer.addHeader(headers)
      for (const row of dataRows) {
        await writer.addRow(row)
      }
      await writer.close()
      return writer.toBuffer()
    }

    // Workbook with a formula cell blocks apply atomically.
    const formulaWorkbook = await buildWorkbook(
      ['name', 'job_title'],
      [{ name: '=SUM(1,2)', job_title: 'Analyst' }]
    )
    const formulaPreview = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .field('entity', 'people')
      .file('file', formulaWorkbook, {
        filename: 'formula.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .send()
    formulaPreview.assertStatus(200)
    assert.deepEqual(formulaPreview.body().data.counts, {
      create: 0,
      skip: 0,
      error: 1,
      disciplines: 0,
    })
    assert.include(formulaPreview.body().data.rows[0].reason, 'spreadsheet formula')

    // Valid people .xlsx workbook previews and commits cleanly.
    const peopleWorkbook = await buildWorkbook(
      ['Full Name', 'Role', 'Days', 'Team', 'Color'],
      [
        {
          'Full Name': 'Kara Zor-El',
          'Role': 'Staff Engineer',
          'Days': 'Mon;Tue;Wed;Thu;Fri',
          'Team': 'Platform',
          'Color': '#2d75da',
        },
      ]
    )
    const preview = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      user
    )
      .field('entity', 'people')
      .file('file', peopleWorkbook, {
        filename: 'people.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .send()
    preview.assertStatus(200)
    assert.deepEqual(preview.body().data.counts, {
      create: 1,
      skip: 0,
      error: 0,
      disciplines: 1,
    })

    const apply = await signedInAs(client.visit('api.csv_imports.store', { companyId }), user)
      .field('entity', 'people')
      .field('baseRevision', String(preview.body().data.baseRevision))
      .file('file', peopleWorkbook, {
        filename: 'people.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .send()
    apply.assertStatus(200)
    assert.equal(apply.body().data.created, 1)
    assert.equal(apply.body().data.disciplinesCreated, 1)
    assert.equal(apply.body().data.changed, true)

    const state = await readState(companyId, true)
    assert.exists(state.resources.find((row) => row.name === 'Kara Zor-El'))
    assert.exists(state.disciplines.find((row) => row.name === 'Platform'))
    await rows.assertHas('audit_events', { scope_id: companyId, action: 'import.csv_applied' })
  })

  test('enforces UploadGuard format, size, permission and field rules on multipart uploads plus CSV semicolon/shifted hints', async ({
    client,
    assert,
  }) => {
    // Viewers are refused with 403 before multipart bytes are accepted.
    const viewer = await setupCompany('viewer')
    const viewerUpload = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .field('entity', 'clients')
      .file('file', Buffer.from('name\nLexCorp\n'), {
        filename: 'clients.csv',
        contentType: 'text/csv',
      })
      .send()
    viewerUpload.assertStatus(403)

    // Promote to editor for UploadGuard format/size/field checks.
    await db
      .from('memberships')
      .where({ user_id: viewer.id, scope_id: companyId })
      .update({ role: 'editor' })

    // Legacy OLE2 .xls masquerading as .xlsx is refused with 415 E_UPLOAD_UNSUPPORTED_FORMAT.
    const ole2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
    const legacyXls = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .field('entity', 'clients')
      .file('file', ole2, {
        filename: 'legacy.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      .send()
    legacyXls.assertStatus(415)
    assert.equal(firstError(legacyXls).code, 'E_UPLOAD_UNSUPPORTED_FORMAT')

    // Oversized upload is refused with 413 E_UPLOAD_TOO_LARGE.
    const oversized = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .field('entity', 'clients')
      .file('file', Buffer.from(`name\n${'a'.repeat(CSV_MAX_BYTES + 16)}`), {
        filename: 'huge.csv',
        contentType: 'text/csv',
      })
      .send()
    oversized.assertStatus(413)
    assert.equal(firstError(oversized).code, 'E_UPLOAD_TOO_LARGE')

    // Unknown scalar field or non-integer baseRevision on multipart is refused with 422.
    const unknownField = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .field('entity', 'clients')
      .field('extra', 'nope')
      .file('file', Buffer.from('name\nAcme\n'), {
        filename: 'clients.csv',
        contentType: 'text/csv',
      })
      .send()
    unknownField.assertStatus(422)

    const badRevision = await signedInAs(
      client.visit('api.csv_imports.store', { companyId }),
      viewer
    )
      .field('entity', 'clients')
      .field('baseRevision', '1.5')
      .file('file', Buffer.from('name\nAcme\n'), {
        filename: 'clients.csv',
        contentType: 'text/csv',
      })
      .send()
    badRevision.assertStatus(422)

    // Semicolon-delimited CSV gets a clear delimiter hint, and shifted ragged rows are refused.
    const semicolon = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'people', csv: 'name;job_title\nAda;Designer\n' })
      .send()
    semicolon.assertStatus(400)
    assert.include(firstError(semicolon).message, 'semicolons (;)')

    const shifted = await signedInAs(
      client.visit('api.csv_import_previews.store', { companyId }),
      viewer
    )
      .json({ entity: 'people', csv: 'name,job_title\nDoe,Jane,Designer\n' })
      .send()
    shifted.assertStatus(400)
    assert.equal(firstError(shifted).code, 'E_INVALID_IMPORT')
  })
})
