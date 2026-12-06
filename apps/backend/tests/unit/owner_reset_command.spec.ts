import { test } from '@japa/runner'
import {
  assertSafeFailure,
  operatorFixture,
  insertOwner,
  withOperatorServer,
} from '#tests/helpers/operator_command_helpers'

const args = ['owner:reset-password', 'bruce@wayne.example', '--confirm-server-stopped']

test.group('owner reset command', () => {
  test('the unaudited reset-link and the approval withdrawal commands are not registered', ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      const discovered = f.command(['list'])
      assert.equal(discovered.status, 0, discovered.output)
      assert.include(discovered.output, 'owner:reset-password')
      assert.include(discovered.output, 'admission:bootstrap')
      assert.notInclude(discovered.output, 'account-kit:reset-link')
      // Approval is for joining: Suspend is the one way to cut off a member (#2744).
      assert.include(discovered.output, 'admission:approve')
      assert.notInclude(discovered.output, 'admission:revoke')
      const withdrawal = f.command(['admission:revoke', '--help'])
      assert.notEqual(withdrawal.status, 0, withdrawal.output)

      const attempted = f.command(['account-kit:reset-link', '--help'])
      assert.notEqual(attempted.status, 0, attempted.output)
      assert.notInclude(attempted.output, '/reset-password#token=')
    } finally {
      f.cleanup()
    }
  })

  test('owner command prints an audited single-use link without changing the credential', ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      const init = f.command(['app:upgrade'])
      assert.equal(init.status, 0, init.output)
      const database = f.inspect()
      insertOwner(database)
      database.close()
      const first = f.command([
        'owner:reset-password',
        '  Bruce@Wayne.EXAMPLE ',
        '--confirm-server-stopped',
      ])
      assert.equal(first.status, 0, first.output)
      const firstResult = JSON.parse(first.stdout.trim()) as { link: string; companyIds: string[] }
      assert.deepEqual(firstResult.companyIds, ['a-studio'])
      assert.match(firstResult.link, /^http:\/\/localhost:8787\/reset-password#token=[^&]+$/)
      const second = f.command(args)
      assert.equal(second.status, 0, second.output)
      const secondResult = JSON.parse(second.stdout.trim()) as { link: string }
      assert.notEqual(firstResult.link, secondResult.link)
      const inspect = f.inspect()
      const audits = inspect.prepare('SELECT * FROM audit_entries').all()
      assert.lengthOf(audits, 2)
      assert.equal(audits[0]!.actor_id, null)
      assert.equal(audits[0]!.operation, 'identity.owner_recovery_issued')
      assert.notInclude(JSON.stringify(audits), firstResult.link.split('#token=').at(-1)!)
      assert.equal(inspect.prepare('SELECT password FROM users').get()!.password, 'old-credential')
      inspect.close()
    } finally {
      f.cleanup()
    }
  })

  test('owner command refuses missing stop intent, non-owner targets and concurrent writers', ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      const database = f.inspect()
      insertOwner(database)
      assert.notEqual(f.command(args.slice(0, -1)).status, 0)
      database.exec('BEGIN IMMEDIATE')
      const locked = f.command(args)
      assertSafeFailure(assert, locked, /Another process holds/)
      database.exec('ROLLBACK')
      database.prepare("UPDATE memberships SET role='admin'").run()
      database.close()
      const denied = f.command(args)
      assert.notEqual(denied.status, 0, denied.output)
      assert.notInclude(denied.output, 'bruce@wayne.example')
      const inspect = f.inspect()
      assert.equal(inspect.prepare('SELECT COUNT(*) AS n FROM password_reset_tokens').get()!.n, 0)
      inspect.close()
    } finally {
      f.cleanup()
    }
  })

  test('an audit failure never prints the issued link', ({ assert, test: t }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      const database = f.inspect()
      insertOwner(database)
      database.close()
      const first = f.command(args)
      assert.equal(first.status, 0, first.output)
      const inspect = f.inspect()
      inspect.exec(
        "CREATE TRIGGER fail_operator_audit BEFORE INSERT ON audit_entries BEGIN SELECT RAISE(ABORT, 'operator audit failed'); END"
      )
      inspect.close()
      const failed = f.command(args)
      const after = f.inspect()
      assert.notEqual(failed.status, 0)
      assert.notInclude(failed.output, '/reset-password#token=')
      assert.equal(after.prepare('SELECT COUNT(*) AS n FROM audit_entries').get()!.n, 1)
      after.close()
    } finally {
      f.cleanup()
    }
  })

  test('a sole-owned company permits recovery even when another company has joint Owners', ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      const database = f.inspect()
      insertOwner(database)
      const now = new Date().toISOString()
      database
        .prepare('INSERT INTO companies (id,name,color,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run('a-loft', 'Stark Industries', '#6366f1', now, now)
      database
        .prepare(
          'INSERT INTO users (id,email,email_verified_at,display_name,password,created_at,updated_at) VALUES (?,?,?,?,?,?,?)'
        )
        .run('tony', 'tony@stark.example', now, 'Tony Stark', 'credential', now, now)
      for (const id of ['bruce', 'tony'])
        database
          .prepare(
            'INSERT INTO memberships (scope_id,user_id,role,status,created_at,updated_at) VALUES (?,?,?,?,?,?)'
          )
          .run('a-loft', id, 'owner', 'active', now, now)
      database.close()
      const recovered = f.command(args)
      assert.equal(recovered.status, 0, recovered.output)
      assert.deepEqual(JSON.parse(recovered.stdout.trim()).companyIds, ['a-studio'])
      const inspect = f.inspect()
      inspect.prepare("DELETE FROM memberships WHERE scope_id='a-studio'").run()
      inspect.close()
      const refused = f.command(args)
      assert.notEqual(refused.status, 0)
      assert.match(refused.output, /sole active Owner/)
    } finally {
      f.cleanup()
    }
  })

  test('a failure writing the second company audit rolls back every audit and prints no link', ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      const database = f.inspect()
      insertOwner(database)
      const now = new Date().toISOString()
      database
        .prepare('INSERT INTO companies (id,name,color,created_at,updated_at) VALUES (?,?,?,?,?)')
        .run('a-loft', 'Stark Industries', '#6366f1', now, now)
      database
        .prepare(
          'INSERT INTO memberships (scope_id,user_id,role,status,created_at,updated_at) VALUES (?,?,?,?,?,?)'
        )
        .run('a-loft', 'bruce', 'owner', 'active', now, now)
      database.exec(
        "CREATE TRIGGER fail_second_audit BEFORE INSERT ON audit_entries WHEN NEW.company_id='a-studio' BEGIN SELECT RAISE(ABORT, 'second audit failed'); END"
      )
      database.close()
      const result = f.command(args)
      assert.notEqual(result.status, 0)
      assert.notInclude(result.output, '/reset-password#token=')
      const inspect = f.inspect()
      assert.equal(inspect.prepare('SELECT COUNT(*) AS n FROM audit_entries').get()!.n, 0)
      inspect.close()
    } finally {
      f.cleanup()
    }
  })

  test('the issued owner link redeems once through the normal HTTP flow and ends every sign-in', async ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      const database = f.inspect()
      insertOwner(database)
      database
        .prepare(
          'INSERT INTO account_sessions (user_id,handle_hash,created_at,last_seen_at,expires_at) VALUES (?,?,?,?,?)'
        )
        .run(
          'bruce',
          'b'.repeat(64),
          new Date().toISOString(),
          new Date().toISOString(),
          '2999-01-01T00:00:00.000Z'
        )
      database.close()
      const issued = f.command(args)
      assert.equal(issued.status, 0, issued.output)
      const token = new URLSearchParams(
        new URL(JSON.parse(issued.stdout.trim()).link).hash.slice(1)
      ).get('token')!
      await withOperatorServer(f, async (origin) => {
        const reset = () =>
          fetch(`${origin}/api/v1/auth/password-reset`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
            body: JSON.stringify({ token, newPassword: 'owner-recovered-password-2026' }),
          })
        const redeemed = await reset()
        assert.equal(redeemed.status, 200)
        const replayed = await reset()
        assert.notEqual(replayed.status, 200)
        const signin = await fetch(`${origin}/api/v1/auth/session`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
          body: JSON.stringify({
            email: 'bruce@wayne.example',
            password: 'owner-recovered-password-2026',
          }),
        })
        assert.equal(signin.status, 200)
      })
      const inspect = f.inspect()
      assert.equal(inspect.prepare('SELECT COUNT(*) AS n FROM password_reset_tokens').get()!.n, 0)
      assert.equal(
        inspect
          .prepare('SELECT COUNT(*) AS n FROM account_sessions WHERE handle_hash = ?')
          .get('b'.repeat(64))!.n,
        0
      )
      assert.equal(
        inspect
          .prepare(
            "SELECT COUNT(*) AS n FROM audit_entries WHERE operation='identity.credentials_changed'"
          )
          .get()!.n,
        1
      )
      inspect.close()
    } finally {
      f.cleanup()
    }
  }).timeout(90000)

  test('owner recovery refuses invalid configuration, addresses and non-disk paths without minting', ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      const database = f.inspect()
      insertOwner(database)
      database.close()
      for (const overrides of [
        { CAPACITYLENS_PUBLIC_URL: 'https://capacity.example.test/path' },
        { CAPACITYLENS_DB: ':memory:' },
        { CAPACITYLENS_DB: `${f.databasePath}.missing` },
      ])
        assert.notEqual(f.command(args, overrides).status, 0)
      assert.notEqual(
        f.command(['owner:reset-password', 'invalid@@wayne.example', '--confirm-server-stopped'])
          .status,
        0
      )
      const inspect = f.inspect()
      assert.equal(inspect.prepare('SELECT COUNT(*) AS n FROM password_reset_tokens').get()!.n, 0)
      inspect.close()
    } finally {
      f.cleanup()
    }
  })
})
