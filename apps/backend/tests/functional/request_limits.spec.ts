import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import server from '@adonisjs/core/services/server'
import { MAX_SERVER_CONNECTIONS } from '#start/resource_limits'
import { recordRootLogger } from '#tests/helpers/data/log_capture'

test.group('request infrastructure', (group) => {
  group.setup(() => freshDatabase())

  test('applies the configured Node connection and request timeouts and rate-limits drop logs', async ({
    assert,
    cleanup,
  }) => {
    const nodeServer = server.getNodeServer()
    assert.exists(nodeServer)
    assert.equal(nodeServer!.maxConnections, MAX_SERVER_CONNECTIONS)
    assert.equal(nodeServer!.requestTimeout, 30_000)
    assert.equal(nodeServer!.timeout, 30_000)

    const calls = recordRootLogger(cleanup, ['warn'])
    nodeServer!.emit('drop')
    nodeServer!.emit('drop')
    assert.lengthOf(calls, 1)
    assert.deepEqual(calls[0]?.args[0], {
      event: 'connection_limit',
      outcome: 'blocked',
      limit: MAX_SERVER_CONNECTIONS,
    })
  })
})
