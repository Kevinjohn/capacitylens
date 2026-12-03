import { test } from '@japa/runner'
import emitter from '@adonisjs/core/services/emitter'
import loggerConfig from '#config/logger'
import { recordRootLogger } from '#tests/helpers/data/log_capture'

test.group('queued mail failures', () => {
  test('queued mail failures are logged under err and serialized without the message', async ({
    assert,
    cleanup,
  }) => {
    const calls = recordRootLogger(cleanup, ['error'])
    const error = new TypeError('Refused mail to clark.kent@wayne.example')
    await emitter.emit('queued:mail:error', { error, mailerName: 'smtp' })
    assert.lengthOf(calls, 1)
    assert.deepEqual(calls[0]?.args, [
      { mailer: 'smtp', err: error },
      'Queued mail delivery failed',
    ])
    const serialized = loggerConfig.loggers.app.serializers!.err!(error)
    assert.deepEqual(serialized, { category: 'unexpected', errorName: 'TypeError' })
    assert.notInclude(JSON.stringify(serialized), 'clark.kent@wayne.example')
  })
})
