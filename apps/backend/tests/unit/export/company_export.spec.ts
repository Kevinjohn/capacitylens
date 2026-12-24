import { test } from '@japa/runner'
import { APP_DATA_KEYS, type AppDataKey } from '@capacitylens/shared/types/entities'
import { buildInternalClientId } from '@capacitylens/shared/data/internalClient'
import InvalidImportException from '#exceptions/invalid_import_exception'
import { seed } from '#database/seed_data/seed'
import {
  COMPANY_EXPORT_FORMAT,
  COMPANY_EXPORT_SCHEMA_VERSION,
  buildCompanyExport,
  parseCompanyExport,
  prepareCompanyImport,
  serializeCompanyExport,
} from '#services/export/company_export'
import {
  exportContext,
  failures,
  fixture,
  freshDocument,
  prepareWithText,
  previousAnswers,
  requireValue,
  resourceKindRefusals,
  textRuleChanges,
} from '#tests/helpers/unit/company_export_helpers'

const original = seed()
const companyId = original.companies[0]?.id ?? ''
const context = {
  companyId,
  memberResourceLinks: [{ memberId: 'member-1', resourceId: original.resources[0]?.id ?? '' }],
}

test.group('beta-native transfer', () => {
  test('round-trips the Internal client ID created for a new company', ({ assert }) => {
    const source = structuredClone(original)
    const internal = fixture(
      source.clients.find((row) => row.companyId === companyId && row.builtin),
      'Internal client'
    )
    internal.id = buildInternalClientId(companyId)
    const exported = buildCompanyExport(source, { companyId, completeness: 'full' })
    const parsed = parseCompanyExport(serializeCompanyExport(exported))
    assert.equal(parsed.data.clients.find((row) => row.builtin)?.id, internal.id)
    assert.equal(
      prepareCompanyImport(parsed, context).data.clients.find((row) => row.builtin)?.id,
      internal.id
    )
  })

  test('round-trips every table, supported private content, archived rows, settings and IDs', ({
    assert,
  }) => {
    const source = structuredClone(original)
    const company = fixture(source.companies[0], 'company')
    company.name = 'Wayne Enterprises'
    source.closures.push({
      id: 'closure-wayne-shutdown',
      companyId,
      createdAt: company.createdAt,
      updatedAt: company.updatedAt,
      name: 'Wayne Foundation Day',
      startDate: '2026-12-25',
      endDate: '2026-12-25',
    })
    const privateClient = fixture(
      source.clients.find((row) => row.builtin !== true),
      'non-Internal client'
    )
    privateClient.isPrivate = true
    privateClient.codeName = 'Project Bat'
    const privateProject = fixture(source.projects[0], 'project')
    privateProject.isPrivate = true
    privateProject.codeName = 'Project Bat Project'
    const placeholder = fixture(
      source.resources.find((row) => row.kind === 'placeholder'),
      'placeholder resource'
    )
    const internalActivity = fixture(
      source.activities.find((row) => row.kind === 'internal'),
      'internal activity'
    )
    const templateBooking = fixture(source.allocations[0], 'allocation')
    source.allocations.push({
      ...templateBooking,
      id: 'a-placeholder-internal',
      resourceId: placeholder.id,
      activityId: internalActivity.id,
      projectId: null,
    })
    const templateTimeOff = fixture(source.timeOff[0], 'time-off row')
    source.timeOff.push({ ...templateTimeOff, id: 'to-placeholder', resourceId: placeholder.id })
    const archived = fixture(source.projects[0], 'project')
    archived.archivedAt = archived.updatedAt
    const built = buildCompanyExport(source, { companyId, completeness: 'full' })
    const parsed = parseCompanyExport(serializeCompanyExport(built))
    const prepared = prepareCompanyImport(parsed, context)
    assert.deepEqual(prepared.data, built.data)
    assert.deepEqual(
      buildCompanyExport(prepared.data, { companyId, completeness: 'full' }).data,
      built.data
    )
    assert.equal(
      prepared.imported,
      APP_DATA_KEYS.reduce((n, key) => n + built.data[key].length, 0)
    )
    assert.equal(parsed.format, COMPANY_EXPORT_FORMAT)
    assert.equal(parsed.schemaVersion, COMPANY_EXPORT_SCHEMA_VERSION)
    assert.equal(parsed.data.companies[0]?.id, companyId)
    assert.lengthOf(built.data.closures, 1)
    assert.equal(
      built.data.clients.find((row) => row.id === privateClient.id)?.codeName,
      'Project Bat'
    )
    assert.equal(
      built.data.projects.find((row) => row.id === privateProject.id)?.codeName,
      'Project Bat Project'
    )
  })

  test('keeps the wire literals existing exports carry', ({ assert }) => {
    assert.equal(COMPANY_EXPORT_FORMAT, 'capacitylens-beta')
    assert.equal(COMPANY_EXPORT_SCHEMA_VERSION, 2)
  })

  test('names the row company companyId in the file and in memory', ({ assert }) => {
    const json = serializeCompanyExport(
      buildCompanyExport(structuredClone(original), { companyId, completeness: 'full' })
    )
    const wire = JSON.parse(json) as { data: { resources: Record<string, unknown>[] } }
    const wireRow = fixture(wire.data.resources[0], 'exported resource')
    assert.equal(wireRow.companyId, companyId)

    const parsedRow = fixture(parseCompanyExport(json).data.resources[0], 'parsed resource')
    assert.equal(parsedRow.companyId, companyId)
  })

  test('projects named portable fields while preserving source objects', ({ assert }) => {
    const source = structuredClone(original) as typeof original & {
      resources: Array<(typeof original.resources)[number] & { Vine?: string }>
    }
    fixture(source.resources[0], 'resource').Vine = 'secret future property'
    const exported = buildCompanyExport(source, { companyId, completeness: 'full' })
    assert.notProperty(exported.data.resources[0], 'Vine')
    assert.propertyVal(source.resources[0], 'Vine', 'secret future property')
  })

  test('rejects malformed data, missing nullable fields, duplicates, wrong scope and unsupported wrappers', ({
    assert,
  }) => {
    const document = buildCompanyExport(original, { companyId, completeness: 'full' })
    const cases: Array<[string, (doc: typeof document) => void]> = [
      [
        'date',
        (doc) => {
          fixture(doc.data.allocations[0], 'allocation').startDate = '2026-02-30'
        },
      ],
      [
        'enum',
        (doc) => {
          fixture(doc.data.allocations[0], 'allocation').status = 'maybe' as never
        },
      ],
      [
        'field',
        (doc) => {
          delete (doc.data.companies[0] as Partial<(typeof doc.data.companies)[0]>).dateStyle
        },
      ],
      [
        'duplicate',
        (doc) => {
          doc.data.clients.push({ ...fixture(doc.data.clients[0], 'client') })
        },
      ],
      [
        'scope',
        (doc) => {
          fixture(doc.data.resources[0], 'resource').companyId = 'other-company'
        },
      ],
      [
        'reference',
        (doc) => {
          fixture(doc.data.projects[0], 'project').clientId = 'missing'
        },
      ],
      [
        'identifier',
        (doc) => {
          fixture(doc.data.resources[0], 'resource').id = 'resource id'
        },
      ],
      [
        'avatar URL',
        (doc) => {
          fixture(
            doc.data.resources.find((row) => row.kind === 'person'),
            'person resource'
          ).avatarUrl = 'https://user:pass@example.test/avatar.png'
        },
      ],
    ]
    for (const [name, corrupt] of cases) {
      const changed = structuredClone(document)
      corrupt(changed)
      assert.throws(
        () => prepareCompanyImport(changed, context),
        InvalidImportException,
        /.+/,
        name
      )
    }
    assert.throws(
      () => parseCompanyExport(JSON.stringify({ schemaVersion: 24, data: original })),
      InvalidImportException
    )
  })

  test('accepts zero-hour planning allocations and keeps external resources on their domain defaults', ({
    assert,
  }) => {
    const source = structuredClone(original)
    fixture(source.allocations[0], 'allocation').hoursPerDay = 0
    const document = buildCompanyExport(source, { companyId, completeness: 'full' })
    assert.equal(
      document.data.allocations.find(({ id }) => id === source.allocations[0]?.id)?.hoursPerDay,
      0
    )
    const external = document.data.resources.find(({ kind }) => kind === 'external')
    assert.equal(external?.workingHoursPerDay, 8)
    const externalBooking = source.allocations.find(
      (row) =>
        source.resources.find((resource) => resource.id === row.resourceId)?.kind === 'external'
    )
    if (!externalBooking) throw new Error('Expected the fixture external allocation')
    externalBooking.hoursPerDay = 1
    assert.throws(
      () => buildCompanyExport(source, { companyId, completeness: 'full' }),
      /zero hours/i
    )
  })

  test('refuses serializer input containing a row from another company', ({ assert }) => {
    const document = buildCompanyExport(original, { companyId, completeness: 'full' })
    const foreign = fixture(
      original.resources.find(({ companyId: owner }) => owner !== companyId),
      'foreign resource'
    )
    document.data.resources.push(structuredClone(foreign))
    assert.throws(() => serializeCompanyExport(document), /companyId/i)
  })

  test('keeps malformed JSON errors display-safe while retaining the parser cause', ({
    assert,
  }) => {
    let error: unknown
    try {
      parseCompanyExport('{"private":"do not echo"')
    } catch (caught) {
      error = caught
    }
    assert.instanceOf(error, InvalidImportException)
    assert.notInclude((error as Error).message, 'do not echo')
    assert.instanceOf((error as Error).cause, SyntaxError)
  })

  test('requires a full export and rejects redacted imports', ({ assert }) => {
    const redacted = buildCompanyExport(original, { companyId, completeness: 'redacted' })
    assert.throws(() => prepareCompanyImport(redacted, context), /full/i)
  })

  test('restores an unchanged full document into a new company without changing scheduling IDs or links', ({
    assert,
  }) => {
    const document = buildCompanyExport(original, { companyId, completeness: 'full' })
    const before = structuredClone(document)
    const destinationId = 'new-company'
    const prepared = prepareCompanyImport(document, { ...context, companyId: destinationId })
    assert.deepEqual(prepared.data.companies, [
      { ...document.data.companies[0], id: destinationId },
    ])
    for (const key of APP_DATA_KEYS) {
      if (key === 'companies') continue
      assert.deepEqual(
        prepared.data[key],
        document.data[key].map((row) => ({ ...row, companyId: destinationId }))
      )
    }
    assert.equal(
      prepared.data.clients.find((row) => row.builtin)?.id,
      document.data.clients.find((row) => row.builtin)?.id
    )
    assert.deepEqual(document, before)
  })

  test('serializes a caller-projected redacted document without inventing names or exposing code names', ({
    assert,
  }) => {
    const source = structuredClone(original)
    const privateClient = fixture(
      source.clients.find((row) => row.builtin !== true),
      'non-Internal client'
    )
    privateClient.isPrivate = true
    privateClient.name = 'Private alias'
    privateClient.codeName = null
    const redacted = buildCompanyExport(source, { companyId, completeness: 'redacted' })
    const json = serializeCompanyExport(redacted)
    assert.include(json, '"name": "Private alias"')
    assert.notInclude(json, 'Private name')
    assert.isNull(
      parseCompanyExport(json).data.clients.find((row) => row.id === privateClient.id)?.codeName
    )
  })

  test('rejects an imported member link to a non-person resource', ({ assert }) => {
    const document = buildCompanyExport(original, { companyId, completeness: 'full' })
    const external = document.data.resources.find((row) => row.kind === 'external')
    if (!external) throw new Error('Expected the fixture external resource')
    assert.throws(
      () =>
        prepareCompanyImport(document, {
          companyId,
          memberResourceLinks: [{ memberId: 'member', resourceId: external.id }],
        }),
      /resource/i
    )
  })

  test('requires placeholder bookings to resolve to their bound project', ({ assert }) => {
    const document = buildCompanyExport(original, { companyId, completeness: 'full' })
    const placeholder = document.data.resources.find((row) => row.kind === 'placeholder')
    const differentProjectActivity = document.data.activities.find(
      (row) => row.kind === 'project' && row.projectId !== placeholder?.projectId
    )
    const booking = document.data.allocations.find((row) => row.resourceId === placeholder?.id)
    if (!placeholder || !differentProjectActivity || !booking) {
      throw new Error('Expected a placeholder fixture booking')
    }
    booking.activityId = differentProjectActivity.id
    booking.projectId = null
    assert.throws(() => prepareCompanyImport(document, context), /bound project/i)
  })

  test('rejects missing Internal client and dangling member resource links without mutation', ({
    assert,
  }) => {
    const document = buildCompanyExport(original, { companyId, completeness: 'full' })
    document.data.clients = document.data.clients.filter((row) => row.builtin !== true)
    const before = structuredClone(document)
    assert.throws(() => prepareCompanyImport(document, context), /Internal/i)
    assert.deepEqual(document, before)
    const valid = buildCompanyExport(original, { companyId, completeness: 'full' })
    assert.throws(
      () =>
        prepareCompanyImport(valid, {
          ...context,
          memberResourceLinks: [{ memberId: 'm', resourceId: 'nope' }],
        }),
      /resource/i
    )
  })
})

test.group('company import failure boundaries', () => {
  for (const key of ['clients', 'projects'] as const) {
    test(`retains the full-export name limit for ${key}`, ({ assert }) => {
      const document = freshDocument()
      const row = requireValue(
        document.data[key].find((item) => key !== 'clients' || !('builtin' in item && item.builtin))
      )
      row.name = 'N'.repeat(101)
      assert.throws(() => prepareCompanyImport(document, exportContext), /name/)
    })
  }

  test('does not expand the public-name limit for redacted documents', ({ assert }) => {
    const document = { ...freshDocument(), completeness: 'redacted' as const }
    const row = requireValue(document.data.clients.find((item) => !item.builtin))
    row.name = 'N'.repeat(101)
    row.isPrivate = false
    const file = JSON.stringify(document)
    assert.throws(() => parseCompanyExport(file), /data\.clients\[\d+\]\.name/)
  })

  test('refuses a file whose rows name their company accountId', ({ assert }) => {
    const file = JSON.stringify(freshDocument()).replaceAll('"companyId":', '"accountId":')
    assert.throws(() => parseCompanyExport(file), /data\.disciplines\[0\]\.companyId/)
  })

  for (const id of ['closure/one', '_closure', 'götham', 'x'.repeat(129)]) {
    test(`refuses identifiers outside the typed planning route contract: ${id}`, ({ assert }) => {
      const document = freshDocument()
      requireValue(document.data.closures[0]).id = id
      assert.throws(() => prepareCompanyImport(document, exportContext), /id/)
    })
  }

  test('preserves the longest stable identifier accepted by typed planning routes', ({
    assert,
  }) => {
    const document = freshDocument()
    const id = `G${'a._~-9'.repeat(21)}0`
    assert.lengthOf(id, 128)
    requireValue(document.data.closures[0]).id = id
    assert.equal(prepareCompanyImport(document, exportContext).data.closures[0]?.id, id)
  })

  for (const [name, corrupt] of failures) {
    test(`refuses ${name} without changing the supplied replacement`, ({ assert }) => {
      const document = freshDocument()
      corrupt(document)
      const before = structuredClone(document)
      assert.throws(() => prepareCompanyImport(document, exportContext), InvalidImportException)
      assert.deepEqual(document, before)
    })
  }

  for (const [title, kind, corrupt, expected] of resourceKindRefusals) {
    test(`refuses ${title} with the import wording`, ({ assert }) => {
      const document = freshDocument()
      const index = document.data.resources.findIndex((row) => row.kind === kind)
      corrupt(requireValue(document.data.resources[index]))
      const path = `data.resources[${index}]`
      const expectedMessage = expected.includes(':')
        ? `${path}.${expected}`
        : `${path}: ${expected}`
      assert.throws(() => prepareCompanyImport(document, exportContext), expectedMessage)
    })
  }

  for (const key of APP_DATA_KEYS) {
    test(`rejects duplicate IDs in ${key}`, ({ assert }) => {
      const document = freshDocument()
      const rows = document.data[key] as Array<{ id: string }>
      assert.isAbove(rows.length, 0)
      rows.push({ ...requireValue(rows[0]) })
      assert.throws(() => prepareCompanyImport(document, exportContext), /duplicates/i)
    })

    test(`requires the complete ${key} table`, ({ assert }) => {
      const document = freshDocument()
      delete (document.data as Partial<typeof document.data>)[key as AppDataKey]
      assert.throws(() => prepareCompanyImport(document, exportContext), new RegExp(`data.${key}`))
    })
  }

  for (const schemaVersion of [0, 1, 3, '2', null, undefined]) {
    test(`rejects unsupported beta version ${String(schemaVersion)}`, ({ assert }) => {
      const document = { ...freshDocument(), schemaVersion }
      assert.throws(() => parseCompanyExport(JSON.stringify(document)), /schemaVersion/)
    })
  }

  test('cannot supply destination scope or member links through document extras', ({ assert }) => {
    const document = { ...freshDocument(), companyId: 'a-loft', memberResourceLinks: [] }
    assert.throws(
      () =>
        prepareCompanyImport(document, {
          companyId: 'a-studio',
          memberResourceLinks: [{ memberId: 'bruce-member', resourceId: 'missing-person' }],
        }),
      /missing-person/
    )
    assert.throws(() => prepareCompanyImport(document, undefined as never), /context/)
  })

  test('returns independent rows and working-day arrays for a prepared replacement', ({
    assert,
  }) => {
    const document = freshDocument()
    const before = structuredClone(document)
    const prepared = prepareCompanyImport(document, exportContext)
    requireValue(prepared.data.companies[0]).name = 'Gotham Studio'
    requireValue(prepared.data.resources[0]).workingDays.push(0)
    assert.deepEqual(document, before)
  })

  for (const key of ['clients', 'projects', 'resources', 'activities'] as const) {
    test(`refuses a deleted ${key} record and drops an empty deletedAt`, ({ assert }) => {
      const deleted = freshDocument()
      Object.assign(requireValue(deleted.data[key][0]), { deletedAt: '2026-10-01T00:00:00.000Z' })
      assert.throws(
        () => prepareCompanyImport(deleted, exportContext),
        new RegExp(`data\\.${key}\\[0\\]\\.deletedAt`)
      )
      const empty = freshDocument()
      Object.assign(requireValue(empty.data[key][0]), { deletedAt: null })
      assert.notProperty(prepareCompanyImport(empty, exportContext).data[key][0], 'deletedAt')
    })
  }

  test('projects access and device fields away rather than importing them', ({ assert }) => {
    const document = freshDocument()
    const input = {
      ...document,
      identities: [{ id: 'bruce-identity' }],
      sessions: [{ token: 'must-not-survive' }],
      memberships: [{ role: 'owner' }],
      activeAccountId: 'a-loft',
    }
    Object.assign(requireValue(input.data.companies[0]), {
      admissionPolicy: 'open',
      role: 'owner',
      theme: 'dark',
    })
    const prepared = prepareCompanyImport(input, exportContext)
    assert.deepEqual(prepared.data, freshDocument().data)
    assert.notInclude(JSON.stringify(prepared), 'must-not-survive')
    assert.notProperty(prepared.data.companies[0], 'admissionPolicy')
    assert.notProperty(prepared.data.companies[0], 'role')
    assert.notProperty(prepared.data.companies[0], 'theme')
  })
})

test.group('company import answers against the previous validator', () => {
  for (const [name, run, expected] of previousAnswers) {
    test(`keeps ${name} ${expected}`, ({ assert }) => {
      assert.equal(run(), expected)
    })
  }

  for (const [name, pick, field, text, previous, current, stored] of textRuleChanges) {
    test(`changes ${name} from ${previous} to ${current}`, ({ assert }) => {
      assert.notEqual(previous, current)
      if (current === 'refused') {
        assert.throws(() => prepareWithText(pick, field, text), InvalidImportException)
      } else {
        assert.equal(pick(prepareWithText(pick, field, text).data)[field], stored)
      }
    })
  }
})
