import { test } from '@japa/runner'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import app from '@adonisjs/core/services/app'
import { fakeAdmission } from '@kevinjohn/adonisjs-account-admission/testing'
import { DevelopmentBootstrapService } from '#services/development_bootstrap_service'

test.group('configuration provider', () => {
  test('git ignores the default and operator runtime database files', ({ assert }) => {
    const ignored = (path: string) => {
      try {
        execFileSync('git', ['check-ignore', '--no-index', '--quiet', path], {
          cwd: resolve(process.cwd(), '../..'),
          stdio: 'ignore',
        })
        return true
      } catch {
        return false
      }
    }
    assert.isTrue(ignored('capacitylens-local.db'))
    assert.isTrue(ignored('apps/backend/tmp/operator.db'))
  })

  for (const failedOperation of ['grantInvitation', 'approve'] as const) {
    test(`a ${failedOperation} bootstrap failure reports safe operator recovery`, async ({
      assert,
      cleanup,
    }) => {
      const calls: string[] = []
      const operator = {
        grantInvitation: async () => {
          calls.push('grantInvitation')
          if (failedOperation === 'grantInvitation') throw new Error('private package detail')
          return {} as never
        },
        approve: async () => {
          calls.push('approve')
          if (failedOperation === 'approve') throw new Error('private package detail')
          return {} as never
        },
      }
      const developmentBootstrap = new DevelopmentBootstrapService()
      const fake = await fakeAdmission(app, { operator } as never)
      cleanup(() => fake.restore())
      let failure: unknown
      try {
        await developmentBootstrap.recordBootstrapAdmission('admin@admin.admin')
      } catch (error) {
        failure = error
      }
      assert.instanceOf(failure, Error)
      assert.include(
        (failure as Error).message,
        developmentBootstrap.buildBootstrapRecoveryMessage()
      )
      assert.notInclude((failure as Error).message, 'private package detail')
      assert.include((failure as Error).message, 'CAPACITYLENS_CREATE_ADMIN_ADMIN=false')
      assert.include((failure as Error).message, 'admission:grant-invitation')
      assert.include((failure as Error).message, 'admission:approve')
      assert.include((failure as Error).message, 'never changes an existing password')
      assert.instanceOf((failure as Error).cause, Error)
      assert.equal(((failure as Error).cause as Error).message, 'private package detail')
      assert.deepEqual(
        calls,
        failedOperation === 'grantInvitation' ? ['grantInvitation'] : ['grantInvitation', 'approve']
      )
    })
  }
})
