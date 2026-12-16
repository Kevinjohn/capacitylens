import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { AppData, ID, ScopedEntity } from '@capacitylens/shared/types/entities'
import type { DomainErrorCode } from '@capacitylens/shared/domain/errors'
import {
  A1,
  A2,
  TS,
  makeActivity,
  makeClient,
  makeCompany,
  makeDiscipline,
  makePerson,
  makePhase,
  makePlaceholder,
  makeProject,
  type Failure,
} from '#tests/helpers/planning/assertion_test_kit'

export function makeWorld(): AppData {
  return {
    ...createEmptyAppData(),
    companies: [makeCompany(A1, 'Wayne Enterprises'), makeCompany(A2, 'Stark Industries')],
    clients: [
      makeClient('c1'),
      makeClient('c-archived', { archivedAt: TS }),
      makeClient('c-loft', { companyId: A2, name: 'Avengers Tower' }),
    ],
    projects: [
      makeProject('p1'),
      makeProject('p2'),
      makeProject('p-archived', { archivedAt: TS }),
      makeProject('p-loft', { clientId: 'c-loft', companyId: A2 }),
      // Active itself, but hidden by its archived client.
      makeProject('p-hidden', { clientId: 'c-archived' }),
    ],
    phases: [
      makePhase('ph1', 'p1'),
      makePhase('ph-loft', 'p-loft', { companyId: A2 }),
      makePhase('ph-hidden', 'p-hidden'),
    ],
    disciplines: [makeDiscipline('d-loft', { companyId: A2 })],
    activities: [
      makeActivity('t1'),
      makeActivity('t2', { projectId: 'p2' }),
      makeActivity('t-all', { kind: 'allProjects', projectId: null }),
      makeActivity('t-archived', { archivedAt: TS }),
      makeActivity('t-loft', { projectId: 'p-loft', companyId: A2 }),
      makeActivity('t-hidden', { projectId: 'p-hidden' }),
      makeActivity('t-in-archived', { projectId: 'p-archived' }),
      // Corrupt rows: one project is gone, the other is in the other company.
      makeActivity('t-orphan', { projectId: 'p-missing' }),
      makeActivity('t-foreign', { projectId: 'p-loft' }),
    ],
    resources: [
      makePerson('r1'),
      makePerson('r-archived', { archivedAt: TS }),
      makePlaceholder('ph-p1', 'p1'),
      makePerson('ph-unbound', { kind: 'placeholder', name: 'Batgirl' }),
      makePerson('ext1', { kind: 'external', name: 'Kord Industries' }),
      makePerson('r-loft', { name: 'Tony Stark', companyId: A2 }),
    ],
  }
}

export const pass = undefined
export const refusal = (code: DomainErrorCode, message: string): Failure => ({ code, message })
export const wrongCompany = (message: string) => refusal('E_REFERENCE_WRONG_COMPANY', message)

export const projectClient = wrongCompany('Project must reference a client in this company.')
export const phaseProject = wrongCompany('Phase must reference a project in this company.')
export const activityProject = wrongCompany('Activity must reference a project in this company.')
export const discipline = wrongCompany('Resource discipline must belong to this company.')
export const placeholderProject = wrongCompany('Placeholder project must belong to this company.')
export const projectRequired = refusal(
  'E_ACTIVITY_PROJECT_REQUIRED',
  'A project-specific activity must be assigned to a project.'
)
export const projectForbidden = refusal(
  'E_ACTIVITY_PROJECT_FORBIDDEN',
  'An internal or all-projects activity cannot belong to a project.'
)
export const phaseForbidden = refusal(
  'E_ACTIVITY_PHASE_FORBIDDEN',
  'An internal or all-projects activity cannot belong to a phase.'
)
export const phaseWrongCompany = refusal(
  'E_ACTIVITY_PHASE_WRONG_COMPANY',
  'Activity phase must belong to this company.'
)
export const phaseNeedsProject = refusal(
  'E_ACTIVITY_PHASE_PROJECT_REQUIRED',
  'An activity with a phase must also belong to that phase’s project.'
)
export const phaseMismatch = refusal(
  'E_ACTIVITY_PHASE_PROJECT_MISMATCH',
  'Activity phase must belong to the activity’s project.'
)
export const avatarForbidden = refusal(
  'E_RESOURCE_AVATAR_URL_FORBIDDEN',
  'Only a person can have an avatar URL.'
)
export const avatarInvalid = refusal(
  'E_RESOURCE_AVATAR_URL_INVALID',
  'Avatar URL must be a normalised HTTPS URL without credentials.'
)
export const bindingForbidden = refusal(
  'E_RESOURCE_PROJECT_FORBIDDEN',
  'Only a placeholder can be assigned to a project.'
)
export const kindChanged = refusal(
  'E_RESOURCE_KIND_IMMUTABLE',
  'A resource’s kind cannot change after creation.'
)
export const references = refusal(
  'E_ALLOCATION_REFERENCES_INVALID',
  'Allocation must reference an existing resource and activity in this company.'
)
export const resourceInactive = refusal(
  'E_ALLOCATION_RESOURCE_INACTIVE',
  'Allocation must reference an active resource in this company.'
)
export const activityInactive = refusal(
  'E_ALLOCATION_ACTIVITY_INACTIVE',
  'Allocation must reference an activity under an active project.'
)
export const attributionForbidden = refusal(
  'E_ALLOCATION_PROJECT_FORBIDDEN',
  'Only an all-projects activity allocation can be attributed to a project.'
)
export const projectInactive = refusal(
  'E_ALLOCATION_PROJECT_INACTIVE',
  'Allocation must reference an activity under an active project in this company.'
)
export const placeholderMismatch = refusal(
  'E_PLACEHOLDER_PROJECT_MISMATCH',
  'A placeholder can only be assigned to activities from its bound project.'
)
export const placeholderUnbound = refusal(
  'E_PLACEHOLDER_PROJECT_MISSING',
  'This placeholder is not bound to a project yet.'
)
export const externalHours = refusal(
  'E_EXTERNAL_ALLOCATION_HOURS',
  'An external party’s allocation can’t carry hours.'
)

export type Stored = ScopedEntity | Record<string, unknown>
export type ScopedRow = [
  title: string,
  expected: Failure | undefined,
  record: Record<string, unknown>,
  existing?: Stored,
  options?: { fullRow?: boolean },
]

/** Register one test per row, each calling assertScopedRefs on a fresh world. */

export const storedProject = makeProject('p1')
export const storedPhase = makePhase('ph1', 'p1')
export const hiddenPhase = makePhase('ph-hidden', 'p-hidden')
export const storedPerson = makePerson('r1')
export const boundPerson = makePerson('r1', { projectId: 'p1' })
export const boundPlaceholder = makePlaceholder('r1', 'p1')
export const projectWithClient = (clientId: ID) => makeProject('p1', { clientId })
export const activityWith = (fields: { projectId?: ID; phaseId: ID }) => makeActivity('t1', fields)
export const avatar = 'https://images.example/bruce.png'
