import { describe, it, expect } from 'vitest'
import { NULLABLE_FIELDS } from '../types/nullableFields.js'
import { createEmptyAppData } from '../types/entities.js'
import type { AppData } from '../types/entities.js'
import { makeAlloc, makeResource } from '../../tests/helpers/capacityTestKit.js'
import {
  buildInternalClient,
  INTERNAL_CLIENT_NAME,
  isCompanyEmptyOfUserContent,
} from './internalClient.js'

const TS = '2026-01-01T00:00:00.000Z'

describe('built-in Internal client', () => {
  it('buildInternalClient uses the deterministic id and reserved name/colour with builtin:true', () => {
    const c = buildInternalClient('a9', TS)
    expect(c).toMatchObject({ companyId: 'a9', name: INTERNAL_CLIENT_NAME, builtin: true })
    expect(c.id).toBe('internal:a9')
  })
})

describe('isCompanyEmptyOfUserContent', () => {
  const internal = buildInternalClient('a9', TS)
  const project: AppData['projects'][number] = {
    ...NULLABLE_FIELDS.projects,
    id: 'p1',
    companyId: 'a9',
    clientId: internal.id,
    name: 'Watchtower',
    color: '#2d75da',
    createdAt: TS,
    updatedAt: TS,
  }

  it.each<[string, Partial<AppData>, boolean]>([
    ['no rows', {}, true],
    ['the Internal client alone', { clients: [internal] }, true],
    ['a client with builtin false', { clients: [{ ...internal, builtin: false }] }, false],
    ['a client with builtin null', { clients: [{ ...internal, builtin: null }] }, false],
    [
      'the Internal client beside an ordinary one',
      { clients: [internal, { ...internal, id: 'c1', builtin: null }] },
      false,
    ],
    ['a resource', { resources: [makeResource()] }, false],
    ['a project', { projects: [project] }, false],
    ['an allocation', { allocations: [makeAlloc()] }, false],
  ])('%s', (_name, rows, expected) => {
    expect(isCompanyEmptyOfUserContent({ ...createEmptyAppData(), ...rows })).toBe(expected)
  })
})
