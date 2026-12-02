/** The variables a package's `configure` command passes to one migration stub. */
export type StubTemplate = Record<string, unknown>

/** A package migration stub whose table CapacityLens creates in its own migration. */
export interface MappedStub {
  /** The stub's path inside the installed package directory, prefixed with the package name. */
  stub: string
  table: string
  /** The app migration, without extension, that creates `table`. */
  migration: string
  template: StubTemplate
}

/** A package migration stub CapacityLens does not install, and why. */
export interface ExcludedStub {
  stub: string
  excluded: string
}

/**
 * One difference the app migrations keep on purpose. It matches a reported difference exactly, so
 * any further change to the same column or constraint is still reported.
 */
export interface SchemaAllowance {
  table: string
  aspect: 'column' | 'index' | 'foreign key' | 'check'
  item: string
  stub: string | null
  app: string | null
  reason: string
}

// CapacityLens keys users and companies by string ids, so every key column is rendered as the
// packages render `--user-id-type string` and `--scope-id-type string`.
const stringKey = (name: string) => `table.string('${name}', 254)`
// The packages resolve the destination with `app.migrationsPath`; the rendered file is written
// elsewhere, so this only has to be a valid relative name.
const destination = 'schema_parity.ts'

const accountKit = {
  migration: {
    path: destination,
    usersTable: JSON.stringify('users'),
    userIdColumn: stringKey('user_id'),
    tokenableIdColumn: stringKey('tokenable_id'),
    inviterIdColumn: stringKey('inviter_id'),
    actorIdColumn: stringKey('approval_actor_id'),
  },
}

const accountAdmission = {
  migration: {
    path: destination,
    usersTable: JSON.stringify('users'),
    userIdColumn: stringKey('user_id'),
    actorIdColumn: stringKey('approval_actor_id'),
  },
}

const accessControl = {
  membershipsTable: 'memberships',
  usersTable: 'users',
  scopeTable: 'companies',
  scopeIdColumn: stringKey('scope_id'),
  userIdColumn: stringKey('user_id'),
  migration: { filename: destination },
}

const confirmActionWithPassword = {
  migration: {
    tableName: 'password_confirmations',
    usersTable: 'users',
    userIdColumn: stringKey('user_id'),
    path: destination,
  },
}

const requestDeduplication = { migration: { filename: destination } }

const masquerade = { migrationDirectory: '', migrationFile: destination }

const kit = '@kevinjohn/adonisjs-account-kit/build/make/migration'

/**
 * Every migration stub the installed `@kevinjohn/*` packages ship, in the order their `configure`
 * commands write them. A stub missing from this list fails the parity test.
 */
export const stubManifest: ReadonlyArray<MappedStub | ExcludedStub> = [
  {
    stub: `${kit}/add_account_columns_to_users.stub`,
    table: 'users',
    migration: '1791763210000_create_users_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_password_reset_tokens.stub`,
    table: 'password_reset_tokens',
    migration: '1791763224000_create_password_reset_tokens_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_email_verification_tokens.stub`,
    table: 'email_verification_tokens',
    migration: '1791763226000_create_email_verification_tokens_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_account_invitations.stub`,
    table: 'account_invitations',
    migration: '1791763232000_create_account_invitations_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_account_transaction_lock.stub`,
    table: 'account_transaction_lock',
    migration: '1791763225000_create_account_transaction_lock_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_social_identities.stub`,
    table: 'social_identities',
    migration: '1791763228000_create_social_identities_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_social_transactions.stub`,
    table: 'social_transactions',
    migration: '1791763229000_create_social_transactions_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_social_sensitive_proofs.stub`,
    table: 'social_sensitive_proofs',
    migration: '1791763230000_create_social_sensitive_proofs_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_social_handoff_codes.stub`,
    table: 'social_handoff_codes',
    migration: '1791763231000_create_social_handoff_codes_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_login_link_tokens.stub`,
    table: 'login_link_tokens',
    migration: '1791763227000_create_login_link_tokens_table',
    template: accountKit,
  },
  {
    stub: `${kit}/create_account_sessions.stub`,
    table: 'account_sessions',
    migration: '1791763211000_create_account_sessions_table',
    template: accountKit,
  },
  {
    stub: `${kit}/add_scope_to_account_invitations.stub`,
    table: 'account_invitations',
    migration: '1791763232000_create_account_invitations_table',
    template: accountKit,
  },
  {
    stub: '@kevinjohn/adonisjs-account-admission/build/stubs/make/migration/create_account_admissions.stub',
    table: 'account_admissions',
    migration: '1791763233000_create_account_admissions_table',
    template: accountAdmission,
  },
  {
    stub: '@kevinjohn/adonisjs-access-control/build/stubs/make/migration/access_control_create_memberships.stub',
    table: 'memberships',
    migration: '1791763214000_create_memberships_table',
    template: accessControl,
  },
  {
    stub: '@kevinjohn/adonisjs-request-deduplication/build/stubs/make/migration/create_request_receipts_table.stub',
    table: 'request_receipts',
    migration: '1791763217000_create_request_receipts_table',
    template: requestDeduplication,
  },
  {
    stub: '@kevinjohn/adonisjs-confirm-action-with-password/build/stubs/migrations/create_password_confirmations_table.stub',
    table: 'password_confirmations',
    migration: '1791763220000_create_password_confirmations_table',
    template: confirmActionWithPassword,
  },
  {
    stub: '@kevinjohn/adonisjs-masquerade/build/stubs/make/migration/create_masquerade_modes.stub',
    table: 'masquerade_modes',
    migration: '1791763216000_create_masquerade_modes_table',
    template: masquerade,
  },
  {
    stub: '@kevinjohn/adonisjs-masquerade/build/stubs/make/migration/create_masquerade_events.stub',
    table: 'masquerade_events',
    migration: '1791763216500_create_masquerade_events_table',
    template: masquerade,
  },
]

/**
 * Tables whose app migration may add columns, indexes, foreign keys and checks of its own, because
 * the app owns the table and a package stub only adds to it.
 */
export const appOwnedTables: Readonly<Record<string, string>> = {
  users: 'CapacityLens creates the users table; Account Kit adds three columns to it.',
}

// users.id is `table.string('id')`, so the app declares each column that references it with the
// same type. The packages' `--user-id-type string` declares 254 characters instead. SQLite does not
// enforce either length.
const userKeyColumns = [
  'account_sessions.user_id',
  'password_reset_tokens.tokenable_id',
  'email_verification_tokens.tokenable_id',
  'login_link_tokens.tokenable_id',
  'account_invitations.inviter_id',
  'account_admissions.user_id',
  'account_admissions.approval_actor_id',
  'social_identities.user_id',
  'social_transactions.user_id',
  'social_sensitive_proofs.user_id',
  'social_handoff_codes.user_id',
]

/** The differences between the app migrations and the package stubs that are kept on purpose. */
export const schemaAllowances: ReadonlyArray<SchemaAllowance> = [
  ...userKeyColumns.map((qualified): SchemaAllowance => {
    const [table, column] = qualified.split('.')
    return {
      table,
      aspect: 'column',
      item: `${column}.type`,
      stub: 'varchar(254)',
      app: 'varchar(255)',
      reason: 'The column has the declared type of users.id, the key it references.',
    }
  }),
  {
    table: 'request_receipts',
    aspect: 'foreign key',
    item: '(scope_id) references companies(id) on delete CASCADE on update NO ACTION',
    stub: null,
    app: 'present',
    reason:
      'CapacityLens scopes receipts to a company, so deleting a company deletes its receipts; ' +
      'the package leaves the scope column unconstrained because it does not know the scope table.',
  },
]
