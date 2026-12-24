import InvalidImportException from '#exceptions/invalid_import_exception'
import { seed } from '#database/seed_data/seed'
import {
  buildCompanyExport,
  parseCompanyExport,
  prepareCompanyImport,
} from '#services/export/company_export'
import type { AppData } from '@capacitylens/shared/types/entities'
import type { CompanyExport } from '#services/export/company_export'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { PRESET_COLORS } from '@capacitylens/shared/lib/color'
import * as fixtures from '#tests/helpers/fixtures'

export function fixture<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Expected ${label} in the test fixture`)
  return value
}

export function requireValue<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) {
    throw new Error('The complete beta fixture is missing a required row.')
  }
  return value
}

export const exportContext = { companyId: 'a-studio', memberResourceLinks: [] }
export const freshDocument = () => {
  const source = seed()
  const company = requireValue(source.companies.find((row) => row.id === exportContext.companyId))
  source.closures.push({
    id: 'gotham-closure',
    companyId: exportContext.companyId,
    name: 'Gotham closure',
    startDate: '2026-12-25',
    endDate: '2026-12-25',
    createdAt: company.createdAt,
    updatedAt: company.updatedAt,
  })
  return buildCompanyExport(source, { companyId: exportContext.companyId, completeness: 'full' })
}
type CorruptDocument = (document: CompanyExport) => void

export const failures: [string, CorruptDocument][] = [
  [
    'zero-capacity placeholders',
    (doc) => {
      requireValue(
        doc.data.resources.find((row) => row.kind === 'placeholder')
      ).workingHoursPerDay = 0
    },
  ],
  [
    'supplementary placeholders',
    (doc) => {
      requireValue(doc.data.resources.find((row) => row.kind === 'placeholder')).engagement =
        'supplementary'
    },
  ],
  [
    'external discipline links',
    (doc) => {
      requireValue(doc.data.resources.find((row) => row.kind === 'external')).disciplineId =
        requireValue(doc.data.disciplines[0]).id
    },
  ],
  ...(['placeholder', 'external'] as const).flatMap((kind) =>
    (['firstAvailableDate', 'lastAvailableDate'] as const).map(
      (field): [string, CorruptDocument] => [
        `${kind} ${field}`,
        (doc) => {
          requireValue(doc.data.resources.find((row) => row.kind === kind))[field] = '2026-10-20'
        },
      ]
    )
  ),
  [
    'numeric strings',
    (doc) => {
      Object.assign(requireValue(doc.data.allocations[0]), { hoursPerDay: '8' })
    },
  ],
  [
    'control characters in identifiers',
    (doc) => {
      requireValue(doc.data.clients[0]).id = 'client\u0000id'
    },
  ],
  [
    'non-finite values',
    (doc) => {
      requireValue(doc.data.allocations[0]).hoursPerDay = Infinity
    },
  ],
  [
    'invalid timestamps',
    (doc) => {
      requireValue(doc.data.clients[0]).updatedAt = '2026-02-30T12:00:00.000Z'
    },
  ],
  [
    'timestamps without milliseconds',
    (doc) => {
      requireValue(doc.data.clients[0]).updatedAt = '2026-11-24T10:11:12Z'
    },
  ],
  [
    'timestamps with a numeric offset',
    (doc) => {
      requireValue(doc.data.clients[0]).updatedAt = '2026-11-24T11:11:12.000+01:00'
    },
  ],
  [
    'timestamps in the year zero',
    (doc) => {
      requireValue(doc.data.clients[0]).updatedAt = '0000-01-01T00:00:00.000Z'
    },
  ],
  [
    'timestamps with an expanded year',
    (doc) => {
      requireValue(doc.data.clients[0]).updatedAt = '+010000-01-01T00:00:00.000Z'
    },
  ],
  [
    'reversed date ranges',
    (doc) => {
      requireValue(doc.data.allocations[0]).endDate = '2020-01-01'
    },
  ],
  [
    'boolean strings',
    (doc) => {
      Object.assign(requireValue(doc.data.companies[0]), { placeholdersEnabled: 'false' })
    },
  ],
  [
    'unsupported time zones',
    (doc) => {
      requireValue(doc.data.companies[0]).timezone = 'Gotham/Invalid'
    },
  ],
  [
    'repeated weekdays',
    (doc) => {
      requireValue(doc.data.resources[0]).workingDays = [1, 1]
    },
  ],
  [
    'half days outside working days',
    (doc) => {
      requireValue(doc.data.resources[0]).workingDays = [1]
      requireValue(doc.data.resources[0]).halfDays = [2]
    },
  ],
  [
    'unsafe avatars',
    (doc) => {
      requireValue(doc.data.resources[0]).avatarUrl =
        'https://bruce:secret@wayne.example/avatar.png'
    },
  ],
  [
    'unsupported text',
    (doc) => {
      requireValue(doc.data.companies[0]).name = 'Wayne\u0000Enterprises'
    },
  ],
  [
    'a missing phase project',
    (doc) => {
      requireValue(doc.data.phases[0]).projectId = 'missing-project'
    },
  ],
  [
    'activity kind/reference disagreement',
    (doc) => {
      requireValue(doc.data.activities[0]).kind = 'internal'
      requireValue(doc.data.activities[0]).projectId = requireValue(doc.data.projects[0]).id
    },
  ],
  [
    'a missing allocation activity',
    (doc) => {
      requireValue(doc.data.allocations[0]).activityId = 'missing-activity'
    },
  ],
  [
    'a missing time-off resource',
    (doc) => {
      requireValue(doc.data.timeOff[0]).resourceId = 'missing-resource'
    },
  ],
  [
    'private Internal',
    (doc) => {
      requireValue(doc.data.clients.find((row) => row.builtin)).isPrivate = true
    },
  ],
  [
    'renamed Internal',
    (doc) => {
      requireValue(doc.data.clients.find((row) => row.builtin)).name = 'Wayne Enterprises'
    },
  ],
  [
    'duplicate Internal',
    (doc) => {
      const row = requireValue(doc.data.clients.find((client) => client.builtin))
      doc.data.clients.push({ ...row, id: 'second-internal' })
    },
  ],
  [
    'a full private name without a code name',
    (doc) => {
      const row = requireValue(doc.data.clients.find((client) => !client.builtin))
      row.isPrivate = true
      row.codeName = null
    },
  ],
]

type ResourceRow = CompanyExport['data']['resources'][number]

// Each refusal the import words for a resource kind's rule, pinned to the field it names.
export const resourceKindRefusals: [
  string,
  ResourceRow['kind'],
  (row: ResourceRow) => void,
  string,
][] = [
  [
    'a half day outside the working week',
    'person',
    (row) => {
      row.workingDays = [1]
      row.halfDays = [2]
    },
    'halfDays: must be a subset of workingDays',
  ],
  ['a nameless person', 'person', (row) => (row.name = null), 'name: is required'],
  ['a nameless external resource', 'external', (row) => (row.name = null), 'name: is required'],
  [
    'a person bound to a project',
    'person',
    (row) => (row.projectId = 'a-project'),
    'projectId: only a placeholder may be bound to a project',
  ],
  [
    'an external resource bound to a project',
    'external',
    (row) => (row.projectId = 'a-project'),
    'projectId: only a placeholder may be bound to a project',
  ],
  [
    'a placeholder avatar',
    'placeholder',
    (row) => (row.avatarUrl = 'https://example.com/avatar.png'),
    'avatarUrl: only a person may have an avatar URL',
  ],
  [
    'an external avatar',
    'external',
    (row) => (row.avatarUrl = 'https://example.com/avatar.png'),
    'avatarUrl: only a person may have an avatar URL',
  ],
  [
    'placeholder availability',
    'placeholder',
    (row) => (row.firstAvailableDate = '2026-10-20'),
    'firstAvailableDate: only a person may have availability dates',
  ],
  [
    'external availability',
    'external',
    (row) => (row.lastAvailableDate = '2026-10-20'),
    'lastAvailableDate: only a person may have availability dates',
  ],
  [
    'an external discipline',
    'external',
    (row) => (row.disciplineId = 'a-discipline'),
    'disciplineId: is not used by external resources',
  ],
  [
    'a person avatar in a non-canonical spelling',
    'person',
    (row) => (row.avatarUrl = 'https://EXAMPLE.com/avatar.png'),
    'avatarUrl: must be a canonical credential-free HTTPS URL',
  ],
  [
    'a supplementary placeholder',
    'placeholder',
    (row) => (row.engagement = 'supplementary'),
    'engagement: must be studio for a placeholder',
  ],
  [
    'a placeholder with its own working week',
    'placeholder',
    (row) => (row.workingDays = [1, 2, 3]),
    'placeholder working pattern must use its canonical default',
  ],
  [
    'an external resource with a colour',
    'external',
    (row) => (row.color = requireValue(PRESET_COLORS[0])),
    'external resource must use its canonical capacity defaults',
  ],
  [
    'an external resource with working hours',
    'external',
    (row) => (row.workingHoursPerDay = 4),
    'external resource must use its canonical capacity defaults',
  ],
  [
    'a contracted external resource',
    'external',
    (row) => (row.employmentType = 'contractor'),
    'external resource must use its canonical capacity defaults',
  ],
]

export type Answer = 'accepted' | 'refused'

export function answer(run: () => unknown): Answer {
  try {
    run()
    return 'accepted'
  } catch (error) {
    if (error instanceof InvalidImportException) return 'refused'
    throw error
  }
}

const importCorrupted = (corrupt: CorruptDocument) => () =>
  answer(() => {
    const document = freshDocument()
    corrupt(document)
    prepareCompanyImport(document, exportContext)
  })

const importCompany = (data: AppData, companyId: string) => () =>
  answer(() =>
    prepareCompanyImport(buildCompanyExport(data, { companyId, completeness: 'full' }), {
      companyId,
      memberResourceLinks: [],
    })
  )

function buildFixtureCompanyData(): AppData {
  const company = fixtures.FIXTURE_COMPANY
  return {
    companies: [company],
    disciplines: [fixtures.FIXTURE_DISCIPLINE],
    resources: [
      fixtures.FIXTURE_RESOURCE,
      fixtures.FIXTURE_RESOURCE_PERSON,
      fixtures.FIXTURE_RESOURCE_EXTERNAL,
    ],
    clients: [buildInternalClient(company.id, company.createdAt), fixtures.FIXTURE_CLIENT],
    projects: [fixtures.FIXTURE_PROJECT],
    phases: [fixtures.FIXTURE_PHASE],
    activities: [
      fixtures.FIXTURE_ACTIVITY,
      fixtures.FIXTURE_ACTIVITY_INTERNAL,
      fixtures.FIXTURE_ACTIVITY_ALL_PROJECTS,
    ],
    allocations: [fixtures.FIXTURE_ALLOCATION, fixtures.FIXTURE_ALLOCATION_ATTRIBUTED],
    timeOff: [fixtures.FIXTURE_TIME_OFF],
    closures: [fixtures.FIXTURE_CLOSURE],
  }
}

/**
 * The answers the import gave before it validated from the entity field table, recorded from the
 * validator at 1fce8c41d over every import fixture and every failure case in this file. The new
 * validator must give the same answer.
 */
export const previousAnswers: [string, () => Answer, Answer][] = [
  ...seed().companies.map((company): [string, () => Answer, Answer] => [
    `the seed company ${company.id}`,
    importCompany(seed(), company.id),
    'accepted',
  ]),
  ['the seed company with a closure', importCorrupted(() => undefined), 'accepted'],
  [
    'the fixture company',
    importCompany(buildFixtureCompanyData(), fixtures.FIXTURE_COMPANY.id),
    'accepted',
  ],
  ...failures.map(([name, corrupt]): [string, () => Answer, Answer] => [
    name,
    importCorrupted(corrupt),
    'refused',
  ]),
  ...(['clients', 'projects'] as const).map((key): [string, () => Answer, Answer] => [
    `a ${key} name over the full-export limit`,
    importCorrupted((doc) => {
      requireValue(doc.data[key].find((row) => !('builtin' in row && row.builtin))).name =
        'N'.repeat(101)
    }),
    'refused',
  ]),
  [
    'a public name over the limit in a redacted document',
    () =>
      answer(() => {
        const document = { ...freshDocument(), completeness: 'redacted' as const }
        const row = requireValue(document.data.clients.find((item) => !item.builtin))
        row.name = 'N'.repeat(101)
        row.isPrivate = false
        parseCompanyExport(JSON.stringify(document))
      }),
    'refused',
  ],
  [
    'rows naming their company accountId',
    () =>
      answer(() =>
        parseCompanyExport(
          JSON.stringify(freshDocument()).replaceAll('"companyId":', '"accountId":')
        )
      ),
    'refused',
  ],
  ...['closure/one', '_closure', 'götham', 'x'.repeat(129)].map(
    (id): [string, () => Answer, Answer] => [
      `the identifier ${id}`,
      importCorrupted((doc) => {
        requireValue(doc.data.closures[0]).id = id
      }),
      'refused',
    ]
  ),
  [
    'the longest identifier',
    importCorrupted((doc) => {
      requireValue(doc.data.closures[0]).id = `G${'a._~-9'.repeat(21)}0`
    }),
    'accepted',
  ],
]

type TextRow = (data: AppData) => Record<string, unknown>
const companyRow: TextRow = (data) => requireValue(data.companies[0]) as never
const allocationRow: TextRow = (data) => requireValue(data.allocations[0]) as never
const placeholderRow: TextRow = (data) =>
  requireValue(data.resources.find((row) => row.kind === 'placeholder')) as never

/**
 * The cases the settled text rule changes: import applies the ordinary write path's text rule and
 * stores text as that path stores it (`cleanText`), so text it used to refuse only for not being
 * canonical now imports in its canonical form, and a blank placeholder name that ordinary writes
 * refuse is refused. Each row: the row and field, the supplied text, the previous and the current
 * answer, and the stored text when it imports.
 */
export const textRuleChanges: [string, TextRow, string, string, Answer, Answer, string | null][] = [
  [
    'a name with doubled inner spacing',
    companyRow,
    'name',
    'Wayne  Enterprises',
    'refused',
    'accepted',
    'Wayne Enterprises',
  ],
  [
    'a name with surrounding spaces',
    companyRow,
    'name',
    ' Wayne Enterprises ',
    'refused',
    'accepted',
    'Wayne Enterprises',
  ],
  [
    'a name in decomposed Unicode',
    companyRow,
    'name',
    'Ge\u0301nosha',
    'refused',
    'accepted',
    'G\u00e9nosha',
  ],
  [
    'a name at the limit followed by a space',
    companyRow,
    'name',
    `${'N'.repeat(100)} `,
    'refused',
    'accepted',
    'N'.repeat(100),
  ],
  [
    'a name padded past the limit with inner spaces',
    companyRow,
    'name',
    `Wayne${' '.repeat(200)}Enterprises`,
    'refused',
    'accepted',
    'Wayne Enterprises',
  ],
  [
    'a note with three line breaks',
    allocationRow,
    'note',
    'Gotham\n\n\nMetropolis',
    'refused',
    'accepted',
    'Gotham\n\nMetropolis',
  ],
  [
    'a note with a tab',
    allocationRow,
    'note',
    'Gotham\tMetropolis',
    'refused',
    'accepted',
    'Gotham Metropolis',
  ],
  ['a blank task', allocationRow, 'task', '   ', 'refused', 'accepted', ''],
  ['an empty placeholder name', placeholderRow, 'name', '', 'accepted', 'refused', null],
]

export function prepareWithText(row: TextRow, field: string, text: string) {
  const document = freshDocument()
  row(document.data)[field] = text
  return prepareCompanyImport(document, exportContext)
}
