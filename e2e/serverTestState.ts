import { expect } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, realpathSync, rmSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const workerDatabaseDirectory = fileURLToPath(new URL('../apps/backend/tmp/', import.meta.url))

/** The API origin and disposable database files belonging to one Playwright worker. */
export interface ServerTarget {
  api: string
  databasePath: string
  templatePath: string
}

let configuredTarget: ServerTarget | undefined
let activeTestToken: string | undefined
/** Current worker API origin; imports observe configuration before a test starts. */
export let API = ''

/** Bind this Playwright worker to the server it started. */
export function configureServerTarget(target: ServerTarget) {
  configuredTarget = target
  API = target.api
}

/** Record the active test's drain-proxy token so ad-hoc request contexts can forward it. */
export function configureTestToken(token: string) {
  activeTestToken = token
}

/** Return the active test's drain-proxy token, if configured. */
export function currentTestToken(): string | undefined {
  return activeTestToken
}

/** Return the active worker's server target. */
export function currentServerTarget(): ServerTarget {
  if (!configuredTarget) throw new Error('This worker has not started its database server.')
  return configuredTarget
}

function currentTarget(): ServerTarget {
  return currentServerTarget()
}

function assertDisposableDatabase(target: ServerTarget) {
  if (
    !/^e2e-worker-\d+-[a-f0-9-]{36}\.db$/.test(basename(target.databasePath)) ||
    resolve(target.databasePath, '..') !== resolve(workerDatabaseDirectory) ||
    !existsSync(target.databasePath) ||
    realpathSync(target.databasePath) !== resolve(target.databasePath)
  )
    throw new Error('The disposable database-backed fixture is unavailable.')
}

/** Verify the server bootstrapped its fixture identity; company resets never recreate credentials. */
export function ensureDbTestAdmin(target: ServerTarget = currentTarget()) {
  assertDisposableDatabase(target)
  const db = new DatabaseSync(target.databasePath, { readOnly: true })
  let found: boolean
  try {
    found = Boolean(db.prepare('SELECT id FROM users WHERE email = ?').get('admin@admin.admin'))
  } finally {
    db.close()
  }
  if (!found)
    throw new Error('The disposable administrator is unavailable; restart the worker fixture.')
}

const companyTables = [
  'companies',
  'clients',
  'disciplines',
  'projects',
  'phases',
  'resources',
  'activities',
  'allocations',
  'time_off',
  'closures',
  'memberships',
  'audit_entries',
  'company_planning_revisions',
  'planning_mutations',
  'account_member_resources',
  'company_settings',
  'company_getting_started_dismissals',
  'product_orientation_dismissals',
  'request_receipts',
  'password_confirmations',
] as const

function orderedCompanyTables(db: DatabaseSync): string[] {
  const remaining = new Set<string>(companyTables)
  const ordered: string[] = []
  while (remaining.size) {
    const next = [...remaining].find((table) => {
      const dependencies = db.prepare(`PRAGMA foreign_key_list("${table}")`).all() as Array<{
        table: string
      }>
      return dependencies.every(
        (dependency) => dependency.table === table || !remaining.has(dependency.table)
      )
    })
    if (!next) throw new Error('Disposable company tables contain a foreign-key cycle.')
    const columns = db.prepare(`PRAGMA table_info("${next}")`).all()
    if (!columns.length) throw new Error(`The disposable schema is missing ${next}.`)
    ordered.push(next)
    remaining.delete(next)
  }
  return ordered
}

function bindFixtureOwner(db: DatabaseSync) {
  const administrator = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('admin@admin.admin') as { id: string } | undefined
  if (!administrator) throw new Error('The disposable administrator is unavailable.')
  const now = new Date().toISOString()
  db.prepare(
    `INSERT INTO memberships (scope_id, user_id, role, status, created_at, updated_at)
    VALUES ('a-studio', ?, 'owner', 'active', ?, ?)`
  ).run(administrator.id, now, now)
}

/** Snapshot the worker's initial company once; identities are never restored from this template. */
export function prepareServerTemplate(target: ServerTarget): void {
  ensureDbTestAdmin(target)
  const db = new DatabaseSync(target.databasePath)
  try {
    orderedCompanyTables(db)
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE')
    try {
      db.exec(
        "DELETE FROM audit_entries; DELETE FROM memberships; DELETE FROM companies WHERE id <> 'a-studio'"
      )
      bindFixtureOwner(db)
      db.exec(
        "INSERT OR IGNORE INTO company_planning_revisions (company_id, revision) VALUES ('a-studio', 0)"
      )
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    rmSync(target.templatePath, { force: true })
    db.prepare('VACUUM INTO ?').run(target.templatePath)
  } finally {
    db.close()
  }
}

type ResetServerOptions = {
  withSeed?: boolean
  target?: ServerTarget
  preserveUsers?: boolean
}

const transientAuthTables = [
  'masquerade_events',
  'masquerade_modes',
  'account_invitations',
  'password_reset_tokens',
  'email_verification_tokens',
  'login_link_tokens',
] as const

function pruneFixtureUsers(db: DatabaseSync) {
  const administrator = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('admin@admin.admin') as { id: string } | undefined
  if (!administrator) throw new Error('The disposable administrator is unavailable.')
  for (const table of transientAuthTables) db.exec(`DELETE FROM "${table}"`)
  db.prepare('DELETE FROM account_admissions WHERE user_id <> ?').run(administrator.id)
  db.prepare('DELETE FROM account_sessions WHERE user_id <> ?').run(administrator.id)
  db.prepare('DELETE FROM adonis_sessions WHERE user_id IS NOT NULL AND user_id <> ?').run(
    administrator.id
  )
  db.prepare('DELETE FROM users WHERE id <> ?').run(administrator.id)
}

/**
 * Restore company-owned tables through SQLite and remove non-admin fixture identities from earlier
 * tests unless `preserveUsers` is set; the bootstrap administrator and its sessions survive.
 *
 * The caller owns request quiescence: no page or request context may still be talking to the
 * worker's API. The per-test fixture in `dbFixtures.ts` holds that before every test; a spec that
 * resets mid-test does so before it opens a page.
 */
export function resetServer({
  withSeed = true,
  target = currentTarget(),
  preserveUsers = false,
}: ResetServerOptions): void {
  ensureDbTestAdmin(target)
  if (
    !existsSync(target.templatePath) ||
    realpathSync(target.templatePath) !== resolve(target.templatePath)
  )
    throw new Error('The disposable company template is unavailable.')
  const db = new DatabaseSync(target.databasePath)
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000')
    const tables = orderedCompanyTables(db)
    db.prepare('ATTACH DATABASE ? AS fixture_template').run(target.templatePath)
    try {
      db.exec('BEGIN IMMEDIATE')
      try {
        for (const table of tables.toReversed()) db.exec(`DELETE FROM "${table}"`)
        if (!preserveUsers) pruneFixtureUsers(db)
        if (withSeed) {
          for (const table of tables) {
            if (table === 'memberships') bindFixtureOwner(db)
            else db.exec(`INSERT INTO "${table}" SELECT * FROM fixture_template."${table}"`)
          }
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    } finally {
      db.exec('DETACH DATABASE fixture_template')
    }
  } finally {
    db.close()
  }
}

/** Read the real worker's company state for persistence assertions. */
export async function serverState(
  request: APIRequestContext,
  target: ServerTarget = currentTarget()
): Promise<
  Record<
    string,
    Array<{
      id: string
      name?: string
      archivedAt?: string
      language?: string
      seriesId?: string
      engagement?: 'studio' | 'supplementary'
      halfDays?: number[]
      avatarUrl?: string
    }>
  >
> {
  const response = await request.get(`${target.api}/api/v1/companies/a-studio/planning`, {
    maxRetries: 1,
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.data
}

/** Read the real worker's archived rows for archive-persistence assertions. */
export async function serverArchiveRows(
  request: APIRequestContext,
  target: ServerTarget = currentTarget()
): Promise<Array<{ id: string; entity: string; label: string; archived: boolean }>> {
  const response = await request.get(`${target.api}/api/v1/companies/a-studio/planning/archive`, {
    maxRetries: 1,
  })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).data.rows
}
/** Returns the named table’s rows without changing the server state.
 * @throws Error when the response omits the table; callers must not treat an omitted table as empty.
 */
export function requireStateRows<T extends Awaited<ReturnType<typeof serverState>>>(
  state: T,
  table: keyof T
): T[keyof T] {
  const rows = state[table]
  if (rows === undefined) throw new Error(`Server state must include the ${String(table)} table`)
  return rows
}
