import { test } from '@japa/runner'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BackupArchive } from '@kevinjohn/adonisjs-sqlite-backup'
import { buildBackupConfig } from '#config/backup'

test.group('backup config', () => {
  test('backup config disables without a directory and keeps 48 bundles unless told otherwise', ({
    assert,
  }) => {
    for (const directory of [undefined, '']) {
      assert.equal(buildBackupConfig({ directory, keep: 7 }).directory, '')
    }
    assert.equal(buildBackupConfig({ directory: '/tmp/b' }).keep, 48)
    const configured = buildBackupConfig({ directory: '/tmp/b', keep: 100 })
    assert.equal(configured.directory, '/tmp/b')
    assert.equal(configured.keep, 100)
  })

  test('a backup directory written with a trailing slash is created when it is missing', ({
    assert,
    cleanup,
  }) => {
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-backup-config-'))
    cleanup(() => rmSync(root, { recursive: true, force: true }))
    const { directory } = buildBackupConfig({ directory: `${root}/backups/` })
    new BackupArchive(directory).prepareDirectory()
    assert.isTrue(statSync(directory).isDirectory())
  })
})
