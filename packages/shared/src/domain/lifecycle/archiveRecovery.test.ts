import { describe, expect, it } from 'vitest'
import { buildPlaceholderCapacityDefaults, createEmptyAppData } from '../../types/entities.js'
import type { Activity, Client, Phase, Project, Resource } from '../../types/entities.js'
import { NULLABLE_FIELDS } from '../../types/nullableFields.js'
import { archiveRecovery } from './archiveRecovery.js'

const TS = '2026-01-01T00:00:00.000Z'
const FIXTURE_CLIENT: Client = {
  ...NULLABLE_FIELDS.clients,
  id: 'fix-c1',
  companyId: 'fix-a1',
  name: 'Fixture Client',
  color: '#2d75da',
  createdAt: TS,
  updatedAt: TS,
}
const FIXTURE_PROJECT: Project = {
  ...NULLABLE_FIELDS.projects,
  id: 'fix-p1',
  companyId: 'fix-a1',
  name: 'Fixture Project',
  clientId: 'fix-c1',
  color: '#2d75da',
  createdAt: TS,
  updatedAt: TS,
}
const FIXTURE_PHASE: Phase = {
  id: 'fix-ph1',
  companyId: 'fix-a1',
  name: 'Fixture Phase',
  projectId: 'fix-p1',
  createdAt: TS,
  updatedAt: TS,
}
const FIXTURE_RESOURCE: Resource = {
  ...NULLABLE_FIELDS.resources,
  id: 'fix-r1',
  companyId: 'fix-a1',
  kind: 'placeholder',
  name: 'Fixture Placeholder',
  jobTitle: 'Fixture Role',
  disciplineId: 'fix-d1',
  employmentType: 'contractor',
  engagement: 'studio',
  workingHoursPerDay: 6,
  ...buildPlaceholderCapacityDefaults(),
  projectId: 'fix-p1',
  color: '#3ace6b',
  isFavourite: true,
  createdAt: TS,
  updatedAt: TS,
}
const FIXTURE_ACTIVITY: Activity = {
  ...NULLABLE_FIELDS.activities,
  id: 'fix-t1',
  companyId: 'fix-a1',
  name: 'Fixture Activity',
  kind: 'project',
  projectId: 'fix-p1',
  phaseId: 'fix-ph1',
  createdAt: TS,
  updatedAt: TS,
}
function requireFixture<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Expected archive recovery fixture row')
  return value
}

const companyId = 'a-studio'
const archivedAt = '2026-10-01T00:00:00.000Z'
function fixture() {
  const data = createEmptyAppData()
  data.clients = [
    {
      ...FIXTURE_CLIENT,
      companyId,
      id: 'client',
      name: 'Secret client',
      isPrivate: true,
      codeName: 'Wayne',
      archivedAt,
    },
  ]
  data.projects = [
    {
      ...FIXTURE_PROJECT,
      companyId,
      id: 'project',
      clientId: 'client',
      name: 'Secret project',
      isPrivate: true,
      codeName: 'Gotham',
      archivedAt,
    },
  ]
  data.phases = [{ ...FIXTURE_PHASE, companyId, id: 'phase', projectId: 'project' }]
  data.activities = [
    {
      ...FIXTURE_ACTIVITY,
      companyId,
      id: 'activity',
      name: 'Research',
      projectId: null,
      phaseId: 'phase',
      archivedAt: null,
    },
  ]
  data.resources = [
    {
      ...FIXTURE_RESOURCE,
      companyId,
      id: 'person',
      name: 'Bruce Wayne',
      jobTitle: 'Secret role',
      archivedAt,
    },
  ]
  return data
}
describe('role-projected archive recovery', () => {
  it('returns identity-only rows for Editors and includes resource detail only for Owners and Admins', () => {
    const data = fixture()
    const editor = archiveRecovery(data, companyId, 'editor')
    expect(editor.rows.map((row) => row.entity).sort()).toEqual([
      'activities',
      'clients',
      'projects',
      'resources',
    ])
    expect(JSON.stringify(editor)).not.toMatch(/Secret|codeName|archivedAt|avatar/)
    for (const row of editor.rows) {
      expect(Object.keys(row).sort()).toEqual(
        (row.entity === 'resources'
          ? ['archived', 'entity', 'group', 'id', 'label', 'parent']
          : ['archived', 'entity', 'id', 'label', 'parent']
        ).sort()
      )
    }
    expect(editor.rows.find((row) => row.id === 'activity')).toMatchObject({
      archived: false,
      parent: { entity: 'projects', id: 'project', label: '"Gotham"' },
    })

    const viewer = archiveRecovery(data, companyId, 'viewer')
    expect(viewer).toEqual(editor)

    const admin = archiveRecovery(data, companyId, 'admin')
    expect(admin.rows.find((row) => row.id === 'client')?.label).toBe('"Wayne"')
    expect(admin.rows.find((row) => row.id === 'project')?.label).toBe('"Gotham"')
    expect(admin.rows.find((row) => row.id === 'person')).toMatchObject({
      entity: 'resources',
      detail: 'Secret role',
    })
    for (const row of admin.rows) {
      expect(Object.keys(row).sort()).toEqual(
        (row.entity === 'resources'
          ? ['archived', 'detail', 'entity', 'group', 'id', 'label', 'parent']
          : ['archived', 'entity', 'id', 'label', 'parent']
        ).sort()
      )
    }

    const owner = archiveRecovery(data, companyId, 'owner')
    expect(owner.rows.find((row) => row.id === 'client')?.label).toBe('Secret client')
    expect(owner.rows.find((row) => row.id === 'person')).toMatchObject({
      entity: 'resources',
      detail: 'Secret role',
    })
  })
  it('omits foreign rows, built-in clients and active visible rows; keeps independently archived children', () => {
    const data = fixture()
    data.clients.push({ ...requireFixture(data.clients[0]), id: 'internal', builtin: true })
    data.resources.push({
      ...requireFixture(data.resources[0]),
      id: 'foreign',
      companyId: 'a-loft',
    })
    data.resources.push({ ...requireFixture(data.resources[0]), id: 'active', archivedAt: null })
    requireFixture(data.activities[0]).archivedAt = archivedAt
    const rows = archiveRecovery(data, companyId, 'editor').rows
    expect(rows.map((row) => row.id).sort()).toEqual(['activity', 'client', 'person', 'project'])
    expect(rows.find((row) => row.id === 'activity')?.archived).toBe(true)
    requireFixture(data.projects[0]).archivedAt = null
    requireFixture(data.clients[0]).archivedAt = null
    expect(
      archiveRecovery(data, companyId, 'editor').rows.find((row) => row.id === 'activity')?.parent
    ).toBeNull()
  })
  it('uses safe malformed private labels and deterministic name/id order', () => {
    const data = fixture()
    requireFixture(data.clients[0]).codeName = ''
    data.resources.push({ ...requireFixture(data.resources[0]), id: 'aaa' })
    const rows = archiveRecovery(data, companyId, 'editor').rows
    expect(JSON.stringify(rows)).not.toContain('Secret')
    expect(rows.filter((row) => row.entity === 'resources').map((row) => row.id)).toEqual([
      'aaa',
      'person',
    ])
  })
  it('classifies every resource group and uses the job title label only for unnamed placeholders', () => {
    const data = fixture()
    const resource = requireFixture(data.resources[0])
    data.resources = [
      { ...resource, id: 'studio', kind: 'person', engagement: 'studio' },
      { ...resource, id: 'supplementary', kind: 'person', engagement: 'supplementary' },
      { ...resource, id: 'external', kind: 'external' },
      { ...resource, id: 'placeholder', kind: 'placeholder', name: '', jobTitle: 'Designer' },
    ]
    expect(
      archiveRecovery(data, companyId, 'editor')
        .rows.filter((row) => row.entity === 'resources')
        .map((row) => row.group)
        .sort()
    ).toEqual(['external', 'placeholders', 'studio', 'supplementary'])
    expect(
      archiveRecovery(data, companyId, 'editor').rows.find((row) => row.id === 'placeholder')?.label
    ).toBe('Designer')
  })
})
