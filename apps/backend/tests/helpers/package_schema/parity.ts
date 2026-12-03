import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { basename, join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import type { BaseSchema } from '@adonisjs/lucid/schema'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import {
  appOwnedTables,
  schemaAllowances,
  stubManifest,
  type ExcludedStub,
  type MappedStub,
} from '#tests/helpers/package_schema/manifest'

/** A migration stub shipped by an installed package, located as its `configure` command finds it. */
export interface MigrationStub {
  /** The package name followed by the stub's path inside the package directory. */
  id: string
  /** The package's exported `stubsRoot`, or its directory when it exports none. */
  root: string
  /** The stub's path relative to `root`, as the package passes it to `makeUsingStub`. */
  path: string
}

type ColumnField = 'type' | 'notnull' | 'default' | 'pk'

/** One table as SQLite reports it. Index, foreign key and check entries ignore constraint names. */
export interface TableSchema {
  columns: Record<string, Record<ColumnField, string>>
  indexes: string[]
  foreignKeys: string[]
  checks: string[]
  /** Table-level settings no pragma lists, such as `autoincrement`. */
  options: string[]
}

/** One way a table built by the app migrations differs from the same table built by the stubs. */
export interface SchemaDifference {
  table: string
  aspect: 'table' | 'column' | 'index' | 'foreign key' | 'check' | 'option'
  item: string
  /** The stub side's value, or `null` when the stub side lacks the item. */
  stub: string | null
  /** The app side's value, or `null` when the app side lacks the item. */
  app: string | null
}

/** Options for {@link compareTableSchemas}. */
export interface CompareOptions {
  /** The app owns the table, so items only the app side has are not differences. */
  appMayAdd?: boolean
}

const columnFields: ColumnField[] = ['type', 'notnull', 'default', 'pk']

function isMapped(entry: MappedStub | ExcludedStub): entry is MappedStub {
  return 'table' in entry
}

/**
 * Lists every migration stub (a `.stub` file that renders a `BaseSchema` class) that the installed
 * `@kevinjohn/*` packages ship, sorted by id.
 */
export async function listMigrationStubs(): Promise<MigrationStub[]> {
  const scope = app.makePath('node_modules', '@kevinjohn')
  const stubs: MigrationStub[] = []
  const names = await readdir(scope)
  for (const name of names.sort()) {
    const packageName = `@kevinjohn/${name}`
    const directory = await realpath(join(scope, name))
    const packageFiles = await readdir(directory, { recursive: true })
    const files: string[] = []
    for (const file of packageFiles) {
      if (!file.endsWith('.stub') || file.split(sep).includes('node_modules')) continue
      // A migration stub is known by what it renders, wherever the package keeps it.
      if (/extends\s+BaseSchema\b/.test(await readFile(join(directory, file), 'utf8')))
        files.push(file)
    }
    if (files.length === 0) continue
    const exported: { stubsRoot?: unknown } = await import(packageName)
    for (const file of files.sort()) {
      const absolute = join(directory, file)
      const root =
        typeof exported.stubsRoot === 'string' &&
        !relative(exported.stubsRoot, absolute).startsWith('..')
          ? exported.stubsRoot
          : directory
      stubs.push({
        id: `${packageName}/${file.split(sep).join('/')}`,
        root,
        path: relative(root, absolute),
      })
    }
  }
  return stubs
}

/**
 * Lists the disagreements between the stub manifest and the installed packages and app
 * migrations: an unlisted stub, a listed stub no package ships, and a mapped migration that is
 * missing or creates a different table.
 */
export async function listManifestProblems(): Promise<string[]> {
  const stubs = await listMigrationStubs()
  const shipped = stubs.map((stub) => stub.id)
  const listed = stubManifest.map((entry) => entry.stub)
  const problems = [
    ...shipped
      .filter((id) => !listed.includes(id))
      .map((id) => `${id} is not in the stub manifest`),
    ...listed
      .filter((id) => !shipped.includes(id))
      .map((id) => `${id} is in the stub manifest, but no installed package ships it`),
  ]
  for (const entry of stubManifest.filter(isMapped)) {
    const source = await readFile(app.migrationsPath(`${entry.migration}.ts`), 'utf8').catch(
      // A missing migration is reported as a problem below rather than thrown.
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null
        throw error
      }
    )
    if (source === null) problems.push(`${entry.migration} does not exist, for ${entry.stub}`)
    else if (!source.includes(`protected tableName = '${entry.table}'`))
      problems.push(`${entry.migration} does not create ${entry.table}, for ${entry.stub}`)
  }
  return problems
}

/** Renders a stub with the AdonisJS stub renderer that the packages' `configure` commands use. */
export async function renderStub(stub: MigrationStub, template: Record<string, unknown>) {
  const stubs = await app.stubs.create()
  const built = await stubs.build(stub.path, { source: stub.root })
  const prepared = await built.prepare(template)
  return prepared.contents
}

/**
 * Migrates a new SQLite file at `path` by running each Lucid migration file's `up`, in order,
 * after `seed`. The connection is released before this returns.
 */
async function migrateDatabase(
  path: string,
  files: string[],
  seed?: (client: QueryClientContract) => Promise<void>
) {
  const connection = `schema_parity_${basename(path, '.sqlite3')}`
  db.manager.add(connection, {
    client: 'better-sqlite3',
    connection: { filename: path },
    useNullAsDefault: true,
    pool: { min: 1, max: 1 },
  })
  try {
    const client = db.connection(connection)
    await seed?.(client)
    for (const file of files) {
      const module: { default: typeof BaseSchema } = await import(pathToFileURL(file).href)
      await new module.default(client, file, false).execUp()
    }
  } finally {
    await db.manager.release(connection)
  }
}

/** The tables the stubs alter rather than create, with the columns they need to exist first. */
async function seedStubPrerequisites(client: QueryClientContract) {
  await client.schema.createTable('users', (table) => {
    table.string('id').primary()
    table.string('password').notNullable()
  })
  await client.schema.createTable('companies', (table) => {
    table.string('id').primary()
  })
}

/** Lists the CHECK constraint bodies in a CREATE TABLE statement, with quoting and spacing normalised. */
export function listCheckConstraints(sql: string) {
  const checks: string[] = []
  for (const match of sql.matchAll(/\bcheck\s*\(/gi)) {
    const start = match.index + match[0].length - 1
    let depth = 0
    let quoted = false
    for (let i = start; i < sql.length; i++) {
      const char = sql[i]
      if (char === "'") quoted = !quoted
      if (quoted) continue
      if (char === '(') depth++
      if (char === ')' && --depth === 0) {
        checks.push(
          sql
            .slice(start + 1, i)
            .replace(/["`]/g, '')
            .replace(/\s+/g, ' ')
            .replace(/\(\s/g, '(')
            .replace(/\s\)/g, ')')
            .trim()
        )
        break
      }
    }
  }
  return checks.sort()
}

/**
 * The text of an index definition after its table name, with identifier quoting and spacing
 * normalised and everything but string literals lowercased.
 */
function readIndexBody(database: DatabaseSync, index: string) {
  const row = database
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = ?")
    .get(index)
  const sql = String(row?.sql ?? '')
    .replace(/["`]/g, '')
    .replace(/\s+/g, ' ')
  return sql
    .replace(/^.*?\bon \S+ ?/i, '')
    .trim()
    .split(/('(?:[^']|'')*')/)
    .map((part, at) => (at % 2 === 0 ? part.toLowerCase() : part))
    .join('')
}

/** Reads one table's columns, indexes, foreign keys and checks, or `null` when it does not exist. */
export function readTableSchema(database: DatabaseSync, table: string): TableSchema | null {
  const definition = database
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table)
  if (!definition) return null
  const columns: TableSchema['columns'] = {}
  for (const column of database
    .prepare('SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_info(?)')
    .all(table)) {
    columns[String(column.name)] = {
      type: String(column.type),
      notnull: String(column.notnull),
      default: String(column.dflt_value),
      pk: String(column.pk),
    }
  }
  const indexes = database
    .prepare('SELECT name, "unique", partial FROM pragma_index_list(?)')
    .all(table)
    .map((index) => {
      // Key columns only, each with its sort direction and collation.
      const keyColumns = database
        .prepare(
          'SELECT name, "desc", coll FROM pragma_index_xinfo(?) WHERE key = 1 ORDER BY seqno'
        )
        .all(String(index.name))
      const names = keyColumns.map((column) => String(column.name))
      const keys = keyColumns.map(
        (column) =>
          `${String(column.name)}${column.desc ? ' desc' : ''}${column.coll === 'BINARY' ? '' : ` collate ${String(column.coll)}`}`
      )
      const kind = index.unique ? 'unique' : 'index'
      // A partial or expression index differs in text the pragmas do not return.
      const shape =
        index.partial || names.includes('null')
          ? ` ${readIndexBody(database, String(index.name))}`
          : ''
      return `${kind} (${keys.join(', ')})${shape}`
    })
  // A composite key is several rows sharing one id, in `seq` order.
  const keysById = new Map<number, Record<string, SQLOutputValue>[]>()
  for (const row of database
    .prepare('SELECT * FROM pragma_foreign_key_list(?) ORDER BY id, seq')
    .all(table)) {
    keysById.set(Number(row.id), [...(keysById.get(Number(row.id)) ?? []), row])
  }
  const foreignKeys = [...keysById.values()].map((rows) => {
    const columnsOf = (side: 'from' | 'to') => rows.map((row) => String(row[side])).join(', ')
    const [{ table: target, on_delete: onDelete, on_update: onUpdate }] = rows
    return `(${columnsOf('from')}) references ${String(target)}(${columnsOf('to')}) on delete ${String(onDelete)} on update ${String(onUpdate)}`
  })
  return {
    columns,
    indexes: indexes.sort(),
    foreignKeys: foreignKeys.sort(),
    checks: listCheckConstraints(String(definition.sql)),
    options: /\bautoincrement\b/i.test(String(definition.sql)) ? ['autoincrement'] : [],
  }
}

function describeColumn(column: Record<ColumnField, string>) {
  return columnFields.map((field) => `${field}=${column[field]}`).join(' ')
}

/** The entries of `items` that `others` lacks, counting repeated entries. */
function subtract(items: string[], others: string[]) {
  const remaining = [...others]
  return items.filter((item) => {
    const at = remaining.indexOf(item)
    if (at === -1) return true
    remaining.splice(at, 1)
    return false
  })
}

/**
 * Compares a table built by the package stubs with the same table built by the app migrations.
 * Pure. Columns are matched by name, so column order is ignored; indexes, foreign keys and checks
 * are compared as sets without their names.
 */
export function compareTableSchemas(
  table: string,
  stub: TableSchema | null,
  appSchema: TableSchema | null,
  options: CompareOptions = {}
): SchemaDifference[] {
  if (!stub || !appSchema) {
    return [
      {
        table,
        aspect: 'table',
        item: table,
        stub: stub ? 'present' : null,
        app: appSchema ? 'present' : null,
      },
    ]
  }
  const differences: SchemaDifference[] = []
  for (const name of new Set([...Object.keys(stub.columns), ...Object.keys(appSchema.columns)])) {
    const stubColumn = stub.columns[name]
    const appColumn = appSchema.columns[name]
    if (!stubColumn || !appColumn) {
      differences.push({
        table,
        aspect: 'column',
        item: name,
        stub: stubColumn ? describeColumn(stubColumn) : null,
        app: appColumn ? describeColumn(appColumn) : null,
      })
      continue
    }
    for (const field of columnFields) {
      if (stubColumn[field] !== appColumn[field]) {
        differences.push({
          table,
          aspect: 'column',
          item: `${name}.${field}`,
          stub: stubColumn[field],
          app: appColumn[field],
        })
      }
    }
  }
  for (const [aspect, key] of [
    ['index', 'indexes'],
    ['foreign key', 'foreignKeys'],
    ['check', 'checks'],
    ['option', 'options'],
  ] as const) {
    for (const item of subtract(stub[key], appSchema[key]))
      differences.push({ table, aspect, item, stub: 'present', app: null })
    for (const item of subtract(appSchema[key], stub[key]))
      differences.push({ table, aspect, item, stub: null, app: 'present' })
  }
  return options.appMayAdd
    ? differences.filter((difference) => difference.stub !== null)
    : differences
}

/** Formats a difference as one line naming the table, the item and both sides. */
export function formatSchemaDifference(difference: SchemaDifference) {
  const side = (value: string | null) => value ?? 'absent'
  return `${difference.table} ${difference.aspect} ${difference.item}: stub ${side(difference.stub)}, app ${side(difference.app)}`
}

/** Runs `callback` with a new directory under the app's `tmp`, where rendered stubs can resolve packages. */
async function withScratchDirectory<T>(callback: (directory: string) => Promise<T>) {
  await mkdir(app.tmpPath(), { recursive: true })
  const directory = await mkdtemp(join(app.tmpPath(), 'schema-parity-'))
  try {
    return await callback(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

function withSqlite<T>(path: string, callback: (database: DatabaseSync) => T) {
  const database = new DatabaseSync(path, { readOnly: true })
  try {
    return callback(database)
  } finally {
    database.close()
  }
}

/**
 * Builds every package-owned table twice, once from the rendered package stubs and once from the
 * app migrations, and lists each difference the allowances do not cover, followed by each
 * allowance that no longer matches a difference.
 *
 * @throws When a mapped stub is not installed; {@link listManifestProblems} reports that first.
 */
export async function listPackageSchemaDifferences(): Promise<string[]> {
  const stubs = await listMigrationStubs()
  const mapped = stubManifest.filter(isMapped)
  return withScratchDirectory(async (directory) => {
    const stubFiles: string[] = []
    for (const [index, entry] of mapped.entries()) {
      const stub = stubs.find((candidate) => candidate.id === entry.stub)
      if (!stub)
        throw new Error(`${entry.stub} is in the stub manifest, but no installed package ships it`)
      const file = join(
        directory,
        `${String(index).padStart(2, '0')}_${basename(stub.path, '.stub')}.ts`
      )
      await writeFile(file, await renderStub(stub, entry.template))
      stubFiles.push(file)
    }
    const stubDatabase = join(directory, 'stubs.sqlite3')
    await migrateDatabase(stubDatabase, stubFiles, seedStubPrerequisites)
    const migrationFiles = await readdir(app.migrationsPath())
    const appMigrations = migrationFiles
      .filter((file) => file.endsWith('.ts'))
      .sort()
      .map((file) => app.migrationsPath(file))
    const appDatabase = join(directory, 'app.sqlite3')
    await migrateDatabase(appDatabase, appMigrations)

    const tables = [...new Set(mapped.map((entry) => entry.table))]
    const differences = withSqlite(stubDatabase, (stubSide) =>
      withSqlite(appDatabase, (appSide) =>
        tables.flatMap((table) =>
          compareTableSchemas(
            table,
            readTableSchema(stubSide, table),
            readTableSchema(appSide, table),
            {
              appMayAdd: table in appOwnedTables,
            }
          )
        )
      )
    )
    const matches = (difference: SchemaDifference, allowance: (typeof schemaAllowances)[number]) =>
      allowance.table === difference.table &&
      allowance.aspect === difference.aspect &&
      allowance.item === difference.item &&
      allowance.stub === difference.stub &&
      allowance.app === difference.app
    return [
      ...differences
        .filter(
          (difference) => !schemaAllowances.some((allowance) => matches(difference, allowance))
        )
        .map(formatSchemaDifference),
      ...schemaAllowances
        .filter((allowance) => !differences.some((difference) => matches(difference, allowance)))
        .map((allowance) => `allowance no longer needed: ${formatSchemaDifference(allowance)}`),
    ]
  })
}
