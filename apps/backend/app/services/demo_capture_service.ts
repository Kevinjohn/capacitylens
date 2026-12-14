// Rows added to the seeded disposable demo so screenshots of every paginated list show a second
// page. Development only: the command refuses anything but the launcher's disposable storage.

import { randomBytes } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { ApplicationService } from '@adonisjs/core/types'
import db from '@adonisjs/lucid/services/db'
import type { LucidModel } from '@adonisjs/lucid/types/model'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import type {
  AuthenticationGuard,
  CurrentAccountInput,
} from '@kevinjohn/adonisjs-account-kit/types'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { NEUTRAL_COLOR, PRESET_COLORS } from '@capacitylens/shared/lib/color'
import { addDaysISO, startOfWeekISO } from '@capacitylens/shared/lib/dateMath'
import { resolveCalendarToday } from '@capacitylens/shared/lib/calendarToday'
import { buildExternalCapacityDefaults } from '@capacitylens/shared/types/entities'
import type { AppData, Weekday } from '@capacitylens/shared/types/entities'
import access from '#config/access_control'
import capacitylens from '#config/capacitylens'
import Company from '#models/company'
import Resource from '#models/resource'
import User from '#models/user'
import { productModels } from '#services/models/product_models'
import { rowAttributes } from '#services/models/row_attributes'
import { AuditService } from '#services/audit_service'
import { MemberResourceLinkService } from '#services/member_resources/member_resource_link_service'
import { PlanningRevisionService } from '#services/planning_revision_service'

/** Rows added to each list: more than one page of 25. */
export const CAPTURE_ROWS = 30

const COMPANY_ID = 'a-studio'
const OWNER_EMAIL = 'admin@admin.admin'
const ROLES = ['admin', 'editor', 'editor', 'viewer'] as const
const WORKING_WEEK: readonly Weekday[] = [1, 2, 3, 4, 5]

const PLACES = [
  'Gotham',
  'Metropolis',
  'Central City',
  'Star City',
  'Coast City',
  'Bludhaven',
  'Keystone',
  'Themyscira',
  'Wakanda',
  'Genosha',
]
const FIRST_NAMES = [
  'Kara',
  'Dinah',
  'Wally',
  'Hal',
  'Barry',
  'Victor',
  'Zatanna',
  'Kate',
  'Jason',
  'Tim',
  'Selina',
  'Harley',
]
const LAST_NAMES = [
  'Kent',
  'Lance',
  'West',
  'Jordan',
  'Allen',
  'Stone',
  'Zatara',
  'Kane',
  'Todd',
  'Drake',
]

/** `count` names pairing each of `first` with each of `second` in turn, from `offset`. */
function pairNames(first: readonly string[], second: readonly string[], count: number, offset = 0) {
  return Array.from({ length: count }, (_, index) => {
    const position = offset + index
    return `${first[position % first.length]} ${second[Math.floor(position / first.length)]}`
  })
}

/** Deterministic fictional people: members, requesters, invitees and archived resources. */
function people(group: number) {
  return pairNames(FIRST_NAMES, LAST_NAMES, CAPTURE_ROWS, group * CAPTURE_ROWS).map((name) => ({
    name,
    email: `${name.toLowerCase().replaceAll(' ', '.')}@example.test`,
  }))
}

/** Members linked to the seeded studio person each one represents. */
const LINKED_MEMBERS = [
  { name: 'Batman', email: 'batman@example.test', role: 'admin', resourceId: 'r-tyler' },
  { name: 'Superman', email: 'superman@example.test', role: 'editor', resourceId: 'r-nike' },
  { name: 'Wonder Woman', email: 'wonderwoman@example.test', role: 'admin', resourceId: 'r-pam' },
  { name: 'The Flash', email: 'flash@example.test', role: 'editor', resourceId: 'r-alex' },
  {
    name: 'Green Lantern',
    email: 'greenlantern@example.test',
    role: 'viewer',
    resourceId: 'r-john-stewart',
  },
] as const

/**
 * A password nobody knows: random, held only for the call that needs it and never printed, logged
 * or stored, so no one can sign in as a capture account.
 */
const unknownPassword = () => randomBytes(24).toString('base64url')

const id = (entity: string, index: number) =>
  `capture-${entity}-${String(index + 1).padStart(2, '0')}`

/** The value at `index` of a non-empty list, wrapping round. */
function cycle<T>(values: readonly T[], index: number): T {
  const value = values[index % values.length]
  if (value === undefined) throw new Error('Demo capture needs a non-empty list')
  return value
}
const color = (index: number) => cycle(PRESET_COLORS, index * 7)

// A session guard that holds the sign-in in memory: requesting admission needs a live sign-in,
// and the command ends each one straight after.
const commandGuard: AuthenticationGuard<CurrentAccountInput> = {
  strategy: 'session',
  name: 'web',
  establish: async (userId, revision, sessionHandle) => ({ userId, revision, sessionHandle }),
  terminate: async () => {},
}

/** Adds the screenshot capture dataset to the seeded disposable demo company. */
@inject()
export class DemoCaptureService {
  #audit: AuditService
  #planningRevisions: PlanningRevisionService

  #memberResourceLinks: MemberResourceLinkService

  constructor(
    audit: AuditService,
    planningRevisions: PlanningRevisionService,
    memberResourceLinks: MemberResourceLinkService
  ) {
    this.#audit = audit
    this.#planningRevisions = planningRevisions
    this.#memberResourceLinks = memberResourceLinks
  }

  /** The demo seed's Owner, refusing production, a missing seed or a second capture. */
  async #requireSeededDemo(app: ApplicationService) {
    if (app.inProduction) throw new Error('Demo capture is forbidden in production')
    const owner = await User.findBy('email', OWNER_EMAIL)
    const membership = owner && (await access.memberships.find(COMPANY_ID, owner.id))
    if (!owner || membership?.role !== 'owner' || membership.status !== 'active') {
      throw new Error('Refusing demo capture: the demo seed is missing')
    }
    if (await db.from('clients').where('id', id('client', 0)).first()) {
      throw new Error('Refusing demo capture: capture rows already exist')
    }
    return owner
  }

  async addCaptureDataset(app: ApplicationService) {
    const owner = await this.#requireSeededDemo(app)
    await this.#addPlanningRows(owner.id)
    await this.#addMembers(owner.id)
    await this.#addAdmissionRequests()
    for (const [index, { email }] of people(2).entries()) {
      await accountKit.operator.invite({
        email,
        role: cycle(ROLES, index),
        scope: COMPANY_ID,
        // The demo has no mail transport, so nothing is delivered and no link is returned.
        deliver: 'send',
      })
    }
  }

  async #addPlanningRows(ownerId: string) {
    const now = new Date().toISOString()
    const stamp = { companyId: COMPANY_ID, createdAt: now, updatedAt: now }
    await new TransactionManager(db).run(async (trx) => {
      const company = await Company.findOrFail(COMPANY_ID, { client: trx })
      // External resources and their section are hidden until the company turns them on.
      company.externalEnabled = true
      company.updatedAt = now
      await company.save()
      const weekStart = startOfWeekISO(
        capacitylens.fixedToday ?? resolveCalendarToday(company.timezone ?? undefined).date,
        company.weekStartsOn ?? 1
      )
      const timeOffHolders = await Resource.query({ client: trx })
        .withScopes((scopes) => scopes.forCompany(COMPANY_ID))
        .where('kind', 'person')
        .whereNull('archived_at')
        .whereNull('first_available_date')
        .whereNull('last_available_date')
        .orderBy('id')
      if (timeOffHolders.length === 0) throw new Error('Refusing demo capture: no seeded people')

      const clientNames = pairNames(
        PLACES,
        ['Gazette', 'Museum', 'Observatory', 'Opera', 'Transit', 'Zoo'],
        2 * CAPTURE_ROWS
      )
      const projectNames = pairNames(
        PLACES,
        ['Rebrand', 'Website', 'Campaign', 'App', 'Launch', 'Annual Report'],
        2 * CAPTURE_ROWS
      )
      const activityNames = pairNames(
        ['Studio', 'Hiring', 'Training', 'Finance', 'Portfolio', 'Research'],
        [
          'review',
          'planning',
          'workshop',
          'sync',
          'retro',
          'clinic',
          'audit',
          'offsite',
          'briefing',
          'showcase',
        ],
        2 * CAPTURE_ROWS
      )
      const disciplineNames = pairNames(
        ['Brand', 'Product', 'Motion', 'Content', 'Service', 'Data'],
        ['Design', 'Strategy', 'Production', 'Research', 'Engineering'],
        CAPTURE_ROWS
      )
      const externalNames = pairNames(
        PLACES,
        ['Print Works', 'Film Co.', 'Sound Lab', 'Type Foundry', 'Photo Studio', 'Translations'],
        CAPTURE_ROWS
      )
      // Each list gets 30 active rows; clients, projects, activities and people also 30 archived.
      const archivedAt = (index: number) => (index < CAPTURE_ROWS ? null : now)
      const rows: Partial<AppData> = {
        clients: clientNames.map((name, index) => ({
          ...stamp,
          id: id('client', index),
          name,
          color: color(index),
          isPrivate: null,
          codeName: null,
          builtin: null,
          archivedAt: archivedAt(index),
        })),
        disciplines: disciplineNames.map((name, index) => ({
          ...stamp,
          id: id('discipline', index),
          name,
          color: color(index),
          sortOrder: 100 + index,
        })),
        projects: projectNames.map((name, index) => ({
          ...stamp,
          id: id('project', index),
          name,
          clientId: id('client', index % 6),
          color: color(index),
          isPrivate: null,
          codeName: null,
          archivedAt: archivedAt(index),
        })),
        resources: [
          ...externalNames.map((name, index) => ({
            ...stamp,
            ...buildExternalCapacityDefaults(),
            id: id('external', index),
            kind: 'external' as const,
            name,
            jobTitle: 'Partner studio',
            avatarUrl: null,
            disciplineId: null,
            projectId: null,
            color: NEUTRAL_COLOR,
            isFavourite: null,
            firstAvailableDate: null,
            lastAvailableDate: null,
            archivedAt: null,
          })),
          ...people(3).map(({ name }, index) => ({
            ...stamp,
            id: id('person', index),
            kind: 'person' as const,
            name,
            jobTitle: 'Designer',
            avatarUrl: null,
            disciplineId: id('discipline', index),
            employmentType: 'permanent' as const,
            engagement: 'studio' as const,
            workingHoursPerDay: 8,
            workingDays: [...WORKING_WEEK],
            halfDays: [],
            projectId: null,
            color: color(index),
            isFavourite: null,
            firstAvailableDate: null,
            lastAvailableDate: null,
            archivedAt: now,
          })),
        ],
        activities: activityNames.map((name, index) => ({
          ...stamp,
          id: id('activity', index),
          name,
          kind: 'internal' as const,
          projectId: null,
          phaseId: null,
          archivedAt: archivedAt(index),
        })),
        // One two-day holiday a week, from eight weeks out, clear of the seeded schedule.
        timeOff: Array.from({ length: CAPTURE_ROWS }, (_, index) => {
          const startDate = addDaysISO(weekStart, 7 * (8 + index))
          return {
            ...stamp,
            id: id('time-off', index),
            resourceId: cycle(timeOffHolders, index).id,
            startDate,
            endDate: addDaysISO(startDate, 1),
            type: 'holiday' as const,
            note: null,
          }
        }),
      }
      for (const key of Object.keys(rows) as (keyof AppData)[]) {
        const keyRows: readonly object[] = rows[key] ?? []
        const Model: LucidModel = productModels[key]
        await Model.createMany(
          keyRows.map((row) => rowAttributes(Model, row)),
          { client: trx }
        )
      }
      await this.#audit.writeAudit(trx, {
        companyId: COMPANY_ID,
        actorId: ownerId,
        action: 'demoCapture',
        entity: 'company',
        entityId: COMPANY_ID,
        fields: Object.keys(rows),
      })
      await this.#planningRevisions.advancePlanningRevision(trx, COMPANY_ID)
    })
  }

  /**
   * Creates an account through the Kit's invitation acceptance, as an invited person does. The
   * acceptance link stays in this call and is consumed at once; nothing prints, logs or keeps it.
   */
  async #acceptInvitation(
    person: { name: string; email: string },
    invitation: { role: string; scope: string | null },
    password: string
  ) {
    const { url } = await accountKit.operator.invite({
      email: person.email,
      ...invitation,
      deliver: 'print',
    })
    const token = url && new URLSearchParams(new URL(url).hash.slice(1)).get('token')
    if (!token) throw new Error('Demo capture needs an invitation link')
    return accountKit.invitations.accept({
      token,
      password,
      registrationData: { name: person.name },
    })
  }

  /**
   * Admitted members with Admin, Editor and Viewer roles. Accepting a company invitation creates
   * the membership; an operator invitation records no approver, so the operator approves each.
   * The first members are linked to the seeded studio people they represent; the rest stay unlinked.
   */
  async #addMembers(ownerId: string) {
    const unlinked = people(0)
      .slice(LINKED_MEMBERS.length)
      .map((person, index) => ({ ...person, role: cycle(ROLES, index) }))
    const links: { userId: string; resourceId: string }[] = []
    for (const member of [...LINKED_MEMBERS, ...unlinked]) {
      const { name, email, role } = member
      const user = await this.#acceptInvitation(
        { name, email },
        { role, scope: COMPANY_ID },
        unknownPassword()
      )
      await admission.operator.approve({ email })
      if ('resourceId' in member) {
        links.push({ userId: String(user.id), resourceId: member.resourceId })
      }
    }
    await new TransactionManager(db).run(async (trx) => {
      for (const { userId, resourceId } of links) {
        await this.#memberResourceLinks.set(trx, {
          companyId: COMPANY_ID,
          userId,
          resourceId,
          expectedRevision: null,
          actorId: ownerId,
        })
      }
    })
  }

  /**
   * People with an account but no company, who signed in and asked to join; each sign-in ended
   * straight after. An invitation without a company creates the account, with Viewer, the role an
   * approval grants by default.
   */
  async #addAdmissionRequests() {
    for (const person of people(1)) {
      const password = unknownPassword()
      await this.#acceptInvitation(person, { role: 'viewer', scope: null }, password)
      const { credential } = await accountKit.authentication.login(
        { email: person.email, password, clientKey: 'demo:capture' },
        commandGuard
      )
      await admission.request(credential)
      await accountKit.authentication.revokeCredential(commandGuard, credential, credential)
    }
  }
}
