import { expect, request as playwrightRequest } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'
import { DatabaseSync } from 'node:sqlite'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mailedLinkToken, waitForMailedLink } from '../packages/tooling/e2eMailbox.mjs'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { FALLBACK_PRESET_COLOR } from '@capacitylens/shared/lib/color'
import { admitIdentityInDatabase } from '../apps/backend/scripts/e2e_identity.mjs'
import { TEST_TOKEN_HEADER } from './drainProxy'
import {
  API,
  currentServerTarget,
  currentTestToken,
  ensureDbTestAdmin,
  resetServer,
} from './serverTestState'

// Keep password-server fixture setup in one place against the active worker's isolated SQLite server.

/** Live binding to the active worker's API origin. */
export { API, API as AUTH_API }

/** The password every auth fixture signs up / signs in with. */
export const AUTH_PASSWORD = 'demo-password-123456'

/** Fixed administrator credentials bootstrapped by each disposable worker server. */
export const BOOTSTRAP_ADMIN = { email: 'admin@admin.admin', password: 'auth-e2e-password-2026' }

const BACKEND_DIRECTORY = fileURLToPath(new URL('../apps/backend/', import.meta.url))

/** Headers carrying the active test's drain-proxy token for ad-hoc request contexts. */
export function testTokenHeaders(): Record<string, string> {
  const token = currentTestToken()
  return token ? { [TEST_TOKEN_HEADER]: token } : {}
}

/** Captures the authenticated session's current masquerade context for one deliberate API action. */
export async function masqueradeTokenHeaders(
  request: APIRequestContext,
  cookie?: string,
  origin?: string
): Promise<Record<string, string>> {
  const baseOrigin = origin ?? currentServerTarget().api
  const headers = { 'sec-fetch-site': 'same-origin', ...(cookie ? { cookie } : {}) }
  const response = await request.get(`${baseOrigin}/api/v1/masquerade`, { headers })
  expect(response.status(), 'read masquerade context for fixture request').toBe(200)
  const masqueradeToken = ((await response.json()) as { data?: { masqueradeToken?: unknown } }).data
    ?.masqueradeToken
  if (typeof masqueradeToken !== 'string' || masqueradeToken.length === 0)
    throw new Error('Authenticated fixture session did not return a masquerade context token.')
  return { ...headers, 'X-Masquerade-Context': masqueradeToken }
}

function openWorkerDatabase(): DatabaseSync {
  const target = currentServerTarget()
  ensureDbTestAdmin(target)
  const db = new DatabaseSync(target.databasePath)
  db.exec('PRAGMA busy_timeout = 5000')
  return db
}

function cookiesOf(setCookie: string): string {
  return setCookie
    .split('\n')
    .map((c) => c.split(';')[0])
    .filter(Boolean)
    .join('; ')
}

/**
 * Reads the address-confirmation link the worker server mailed `email` from its mail sink.
 * @throws When no confirmation link arrives.
 */
export function readMailedConfirmationLink(email: string): Promise<string> {
  return waitForMailedLink(`${currentServerTarget().databasePath}-mail`, email, 'verify-email')
}

/**
 * Confirms a signed-up fixture identity: reads the mailed confirmation link and spends its token
 * through the API route the confirmation page calls, choosing `password` (AUTH_PASSWORD by
 * default). `confirm-email.auth.spec.ts` covers the page itself.
 * @throws When no confirmation link arrives.
 */
export async function confirmFixtureIdentity(
  ctx: APIRequestContext,
  email: string,
  password = AUTH_PASSWORD
): Promise<void> {
  const link = await readMailedConfirmationLink(email)
  const confirmation = await ctx.put(
    `${currentServerTarget().api}/api/v1/auth/email-verification`,
    {
      data: { token: mailedLinkToken(link), password },
      headers: { 'sec-fetch-site': 'same-origin' },
    }
  )
  expect(confirmation.status(), `confirm ${email}: ${await confirmation.text()}`).toBe(200)
}

async function postSignUp(
  ctx: APIRequestContext,
  email: string,
  name = email.split('@')[0]
): Promise<string> {
  const headers = { 'sec-fetch-site': 'same-origin' }
  const res = await ctx.post(`${currentServerTarget().api}/api/v1/auth/account`, {
    data: { email, name },
    headers,
  })
  expect(res.status(), `sign-up ${email}`).toBe(202)
  await confirmFixtureIdentity(ctx, email)
  admitTestUser(email)
  return signInUser(ctx, email)
}

/** Signs an existing fixture identity in through the product route and returns its cookie. */
export async function signInUser(
  ctx: APIRequestContext,
  email: string,
  password = AUTH_PASSWORD
): Promise<string> {
  const signIn = await ctx.post(`${currentServerTarget().api}/api/v1/auth/session`, {
    data: { email, password },
    headers: { 'sec-fetch-site': 'same-origin' },
  })
  expect(signIn.ok(), `sign-in ${email}`).toBeTruthy()
  return cookiesOf(signIn.headers()['set-cookie'] ?? '')
}

/**
 * Admits a confirmed fixture identity, standing in for the operator approval a real installation
 * needs. The admission spec drives approval through the UI.
 * @throws When the identity is absent.
 */
export function admitTestUser(email: string): void {
  const db = openWorkerDatabase()
  try {
    admitIdentityInDatabase(db, email)
  } finally {
    db.close()
  }
}

/**
 * Seed disposable role/access fixtures in the worker's SQLite database. Real invitation tests use
 * the addressed invite path.
 * @throws When the user is absent or database writes fail.
 */
export function createTestMember(
  companyId: string,
  email: string,
  role: 'admin' | 'editor' | 'viewer'
): void {
  const db = openWorkerDatabase()
  try {
    const user = db
      .prepare('SELECT id FROM users WHERE lower(email) = ?')
      .get(email.toLowerCase()) as { id: string } | undefined
    if (!user) throw new Error(`Missing E2E fixture identity for ${email}`)
    const now = new Date().toISOString()
    db.prepare(
      `INSERT INTO memberships (scope_id, user_id, role, status, created_at, updated_at)
       VALUES (?, ?, ?, 'active', ?, ?)`
    ).run(companyId, user.id, role, now, now)
  } finally {
    db.close()
  }
}

/** Revokes a disposable E2E user's real session access without relying on browser cookie timing. */
export function revokeTestSessions(email: string): void {
  const db = openWorkerDatabase()
  try {
    const user = db
      .prepare('SELECT id FROM users WHERE lower(email) = ?')
      .get(email.toLowerCase()) as { id: string } | undefined
    if (!user) throw new Error(`Missing E2E fixture identity for ${email}`)
    const removed = db.prepare('DELETE FROM account_sessions WHERE user_id = ?').run(user.id)
    if (removed.changes === 0) throw new Error(`Missing E2E fixture session for ${email}`)
  } finally {
    db.close()
  }
}

/**
 * Sign up one user in an isolated request context and return its email and signed-in session
 * cookie. Use `signUpUserWithId` when the test also needs the user ID.
 */
export async function signUpUser(
  email: string,
  name?: string
): Promise<{ email: string; cookie: string }> {
  const ctx = await playwrightRequest.newContext({ extraHTTPHeaders: testTokenHeaders() })
  try {
    const cookie = await postSignUp(ctx, email, name)
    return { email, cookie }
  } finally {
    await ctx.dispose()
  }
}

/**
 * Replaces the worker's seeded company with one fresh fixture company owned by `cookie`'s user,
 * leaving `BOOTSTRAP_ADMIN` membership-free for access-recovery scenarios.
 */
export async function bootstrapOrg(
  request: APIRequestContext,
  cookie: string,
  name: string
): Promise<string> {
  const target = currentServerTarget()
  const identity = await request.get(`${target.api}/api/v1/auth/me`, {
    headers: { cookie, 'sec-fetch-site': 'same-origin' },
  })
  expect(identity.status(), 'fixture owner must have a real native session').toBe(200)
  const userId = ((await identity.json()) as { data?: { user?: { id?: unknown } } }).data?.user?.id
  if (typeof userId !== 'string' || userId.length === 0)
    throw new Error('Auth E2E session has no user.')
  const companyName = name.trim()
  if (!companyName) throw new Error('Auth E2E fixture company requires a name.')

  resetServer({ withSeed: false, target, preserveUsers: true })
  const db = openWorkerDatabase()
  try {
    const user = db.prepare('SELECT id FROM users WHERE id = ?').get(userId) as
      { id: string } | undefined
    if (!user) throw new Error('Auth E2E session user is absent from the fixture database.')
    db.exec('PRAGMA foreign_keys = ON')
    const companyId = crypto.randomUUID()
    const now = new Date().toISOString()
    const internal = buildInternalClient(companyId, now)
    db.exec('BEGIN IMMEDIATE')
    try {
      db.prepare(
        `INSERT INTO companies (
           id, name, color, scheduling_mode, timezone, week_starts_on, working_days, language,
           disciplines_enabled, placeholders_enabled, external_enabled, inline_activity_create_enabled,
           show_task_field_in_schedule, capacity_overview_access, date_style, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        companyId,
        companyName,
        FALLBACK_PRESET_COLOR,
        'days',
        null,
        JSON.stringify(1),
        JSON.stringify([1, 2, 3, 4, 5]),
        null,
        0,
        0,
        0,
        0,
        null,
        null,
        null,
        now,
        now
      )
      db.prepare(
        `INSERT INTO clients (id, company_id, name, color, builtin, created_at, updated_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`
      ).run(internal.id, companyId, internal.name, internal.color, now, now)
      db.prepare(
        `INSERT INTO memberships (scope_id, user_id, role, status, created_at, updated_at)
         VALUES (?, ?, 'owner', 'active', ?, ?)`
      ).run(companyId, userId, now, now)
      db.prepare('INSERT INTO company_planning_revisions (company_id, revision) VALUES (?, 1)').run(
        companyId
      )
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    return companyId
  } finally {
    db.close()
  }
}

/** Seeds scenario data through an authenticated typed planning intent at the current revision. */
export async function sendPlanningIntent(
  request: APIRequestContext,
  cookie: string,
  companyId: string,
  intent: Record<string, unknown>
): Promise<unknown> {
  const api = currentServerTarget().api
  const headers = { cookie, 'sec-fetch-site': 'same-origin' }
  const snapshot = await request.get(`${api}/api/v1/companies/${companyId}/planning`, {
    headers,
  })
  expect(snapshot.status(), `read planning revision for ${String(intent.operation)}`).toBe(200)
  const revision = ((await snapshot.json()) as { data?: { revision?: unknown } }).data?.revision
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision))
    throw new Error('The fixture planning read did not return a revision.')
  const url = `${api}/api/v1/companies/${companyId}/planning/mutations`
  const response = await request.post(url, {
    headers: await masqueradeTokenHeaders(request, cookie, api),
    data: { mutationId: crypto.randomUUID(), baseRevision: revision, intent },
  })
  expect(
    response.status(),
    `seed planning intent ${String(intent.operation)}: ${await response.text()}`
  ).toBe(200)
  return (await response.json()).data
}

/** Creates a fully specified person through the planning mutation route for browser scenarios. */
export async function createTestPerson(
  request: APIRequestContext,
  cookie: string,
  companyId: string,
  person: { id: string; name: string; jobTitle: string; color?: string; avatarUrl?: string | null }
): Promise<void> {
  await sendPlanningIntent(request, cookie, companyId, {
    operation: 'resource.create',
    id: person.id,
    fields: {
      kind: 'person',
      name: person.name,
      jobTitle: person.jobTitle,
      avatarUrl: person.avatarUrl ?? null,
      disciplineId: null,
      employmentType: 'permanent',
      engagement: 'studio',
      workingHoursPerDay: 8,
      workingDays: [1, 2, 3, 4, 5],
      halfDays: [],
      projectId: null,
      color: person.color ?? '#76a5e7',
      isFavourite: null,
      firstAvailableDate: null,
      lastAvailableDate: null,
    },
  })
}

/** Sign up one user and resolve its user ID via `GET /api/v1/auth/me`. */
export async function signUpUserWithId(
  email: string,
  name?: string
): Promise<{ email: string; cookie: string; userId: string }> {
  const ctx = await playwrightRequest.newContext({ extraHTTPHeaders: testTokenHeaders() })
  try {
    const cookie = await postSignUp(ctx, email, name)
    const me = await ctx.get(`${currentServerTarget().api}/api/v1/auth/me`, {
      headers: { cookie },
    })
    const userId = (await me.json()).data.user.id as string
    return { email, cookie, userId }
  } finally {
    await ctx.dispose()
  }
}

/**
 * Issues an operator invitation against the worker server's database and returns its acceptance
 * path and fragment.
 * @throws When the command fails or prints no link.
 */
export function printTestInvitation(
  email: string,
  role: 'admin' | 'editor' | 'viewer',
  companyId?: string
): string {
  return printOperatorLink(
    [
      'account-kit:invite',
      email,
      `--role=${role}`,
      ...(companyId === undefined ? [] : [`--scope=${companyId}`]),
      '--print',
    ],
    'invitation'
  )
}

/** Provisions a reset link through Account Kit's operator API; returns its path and fragment. */
export function printTestResetLink(email: string): string {
  ensureDbTestAdmin(currentServerTarget())
  const result = spawnSync(
    process.execPath,
    ['--import=@poppinss/ts-exec', 'scripts/e2e_reset_link.mjs', email],
    {
      cwd: BACKEND_DIRECTORY,
      encoding: 'utf8',
      timeout: 30_000,
      env: operatorFixtureEnvironment(),
    }
  )
  if (result.error || result.status !== 0)
    throw new Error(`E2E reset-link fixture failed (${result.status ?? 'spawn'}).`)
  const url = /"url":"([^"]+)"/.exec(result.stdout)?.[1]
  if (!url) throw new Error('The E2E reset-link fixture returned no link.')
  const { pathname, hash } = new URL(url)
  return pathname + hash
}

function printOperatorLink(args: string[], label: string): string {
  ensureDbTestAdmin(currentServerTarget())
  const result = spawnSync(process.execPath, ['ace.js', ...args], {
    cwd: BACKEND_DIRECTORY,
    encoding: 'utf8',
    timeout: 30_000,
    env: operatorFixtureEnvironment(),
  })
  if (result.error || result.status !== 0)
    throw new Error(`Operator ${label} fixture failed (${result.status ?? 'spawn'}).`)
  const link = /"url":"([^"]+)"/.exec(result.stdout)?.[1]
  if (!link) throw new Error(`The operator ${label} command printed no link.`)
  const { pathname, hash } = new URL(link)
  return pathname + hash
}

function operatorFixtureEnvironment(): NodeJS.ProcessEnv {
  const target = currentServerTarget()
  const port = new URL(target.api).port
  return {
    ...process.env,
    NODE_ENV: 'development',
    HOST: '127.0.0.1',
    PORT: port,
    LOG_LEVEL: 'error',
    APP_KEY: 'capacitylens-e2e-key-0123456789abcdef',
    APP_URL: `http://127.0.0.1:${port}`,
    CAPACITYLENS_DB: target.databasePath,
    CAPACITYLENS_ALLOW_OPEN_SIGN_UP: '1',
    CAPACITYLENS_CREATE_ADMIN_ADMIN: 'false',
    CAPACITYLENS_PUBLIC_URL: target.api,
  }
}
