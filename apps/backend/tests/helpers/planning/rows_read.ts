import db from '@adonisjs/lucid/services/db'

type Row = Record<string, unknown>

/** Every row the commit's `select *` reads returned from `table`, while `run` sends its request. */
export async function captureRowsRead(
  table: 'allocations' | 'time_off',
  run: () => Promise<{ assertStatus(status: number): void }>
) {
  const rows: Row[] = []
  const record = (response: unknown, query: { sql?: unknown }) => {
    if (
      typeof query.sql === 'string' &&
      new RegExp(`^select \\* from [\`"]${table}[\`"]`).test(query.sql) &&
      Array.isArray(response)
    ) {
      rows.push(...(response as Row[]))
    }
  }
  const clients = new Set([db.connection().getReadClient(), db.connection().getWriteClient()])
  for (const knex of clients) knex.on('query-response', record)
  try {
    const response = await run()
    response.assertStatus(200)
  } finally {
    for (const knex of clients) knex.off('query-response', record)
  }
  return rows
}
