import { test } from '@japa/runner'
import { DatabaseSync } from 'node:sqlite'
import {
  compareTableSchemas,
  formatSchemaDifference,
  listManifestProblems,
  listPackageSchemaDifferences,
  readTableSchema,
} from '#tests/helpers/package_schema/parity'

test.group('package schema parity', () => {
  test('every package migration stub is mapped to an app table or excluded', async ({ assert }) => {
    assert.deepEqual(await listManifestProblems(), [])
  })

  test('each package table matches its app migration', async ({ assert }) => {
    assert.deepEqual(await listPackageSchemaDifferences(), [])
  }).timeout(20_000)
})

test.group('schema comparator', () => {
  test('reports a nullability, a check and an index difference', ({ assert }) => {
    const schemas = [
      `CREATE TABLE heroes (id integer primary key, alias varchar(64) not null,
        CHECK (alias <> 'Bruce Wayne'))`,
      `CREATE TABLE heroes (id integer primary key, alias varchar(64),
        CHECK (alias <> 'Clark Kent'));
       CREATE UNIQUE INDEX heroes_alias_unique ON heroes (alias)`,
    ].map((sql) => {
      const database = new DatabaseSync(':memory:')
      try {
        database.exec(sql)
        return readTableSchema(database, 'heroes')
      } finally {
        database.close()
      }
    })

    assert.deepEqual(
      compareTableSchemas('heroes', schemas[0], schemas[1]).map(formatSchemaDifference),
      [
        'heroes column alias.notnull: stub 1, app 0',
        'heroes index unique (alias): stub absent, app present',
        "heroes check alias <> 'Bruce Wayne': stub present, app absent",
        "heroes check alias <> 'Clark Kent': stub absent, app present",
      ]
    )
  })

  test('reports index predicate, direction, collation and autoincrement differences', ({
    assert,
  }) => {
    // Keyword case is not a difference; the case of a string literal is.
    const [stub, appSchema] = [
      `CREATE TABLE villains (id integer primary key autoincrement, alias varchar(64));
       CREATE INDEX villains_known ON villains (alias) WHERE alias IS NOT NULL;
       CREATE UNIQUE INDEX villains_alias ON villains (alias) WHERE alias <> 'Joker';
       CREATE INDEX villains_since ON villains (id DESC, alias COLLATE NOCASE)`,
      `CREATE TABLE villains (id integer primary key, alias varchar(64));
       CREATE INDEX villains_known ON villains (alias) where alias is not null;
       CREATE UNIQUE INDEX villains_alias ON villains (alias) WHERE alias <> 'JOKER';
       CREATE INDEX villains_since ON villains (id, alias)`,
    ].map((sql) => {
      const database = new DatabaseSync(':memory:')
      try {
        database.exec(sql)
        return readTableSchema(database, 'villains')
      } finally {
        database.close()
      }
    })

    assert.deepEqual(compareTableSchemas('villains', stub, appSchema).map(formatSchemaDifference), [
      'villains index index (id desc, alias collate NOCASE): stub present, app absent',
      "villains index unique (alias) (alias) where alias <> 'Joker': stub present, app absent",
      'villains index index (id, alias): stub absent, app present',
      "villains index unique (alias) (alias) where alias <> 'JOKER': stub absent, app present",
      'villains option autoincrement: stub present, app absent',
    ])
  })
})
