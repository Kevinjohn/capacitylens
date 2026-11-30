import { test } from '@japa/runner'
import MaintenanceProvider from '#providers/maintenance_provider'

test.group('maintenance provider', () => {
  for (const state of ['isTerminating', 'isTerminated'] as const) {
    test(`a server whose shutdown already began (${state}) starts no maintenance`, async ({
      assert,
    }) => {
      const application = {
        container: { make: async () => ({ on() {} }) },
        inTest: false,
        isTerminating: state === 'isTerminating',
        isTerminated: state === 'isTerminated',
        // The provider registers its shutdown hook before the first pass, so failing here stops a
        // regression before it opens the database and keeps the test run alive.
        terminating: () => assert.fail('Maintenance was set up after shutdown began'),
      }
      const provider = new MaintenanceProvider(application as never)
      await provider.ready()
      await provider.shutdown()
    })
  }

  test('a running server stops background maintenance when shutdown begins', async ({ assert }) => {
    const hooks: Array<() => unknown> = []
    const passes: string[] = []
    // The provider resolves its maintenance service from this application's container.
    const storageMaintenance = {
      createMaintenance: () => ({
        run: async () => void passes.push('run'),
        stop: async () => void passes.push('stop'),
      }),
    }
    const application = {
      container: { make: async () => storageMaintenance },
      inTest: false,
      isTerminating: false,
      isTerminated: false,
      terminating: (hook: () => unknown) => hooks.push(hook),
    }
    const provider = new MaintenanceProvider(application as never)
    await provider.ready()
    assert.lengthOf(hooks, 1, 'the provider registers one shutdown hook')
    await hooks[0]()
    await provider.shutdown()
    assert.deepEqual(passes, ['run', 'stop'])
  })
})
