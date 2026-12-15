import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDemoEnvironment } from './container-entrypoint.mjs'

test('demo environment configures disposable storage and development credentials', () => {
  const demo = buildDemoEnvironment({ PORT: '8080' }, '/app/backend', 'abc123')
  assert.equal(demo.demoDir, '/app/backend/tmp/demo-l0-abc123')
  assert.equal(demo.databasePath, '/app/backend/tmp/demo-l0-abc123/.demo.db')
  assert.equal(demo.env.NODE_ENV, 'development')
  assert.equal(demo.env.HOST, '0.0.0.0')
  assert.equal(demo.env.PORT, '8080')
  assert.equal(demo.env.APP_URL, 'http://localhost:8080')
  assert.equal(demo.env.CAPACITYLENS_PUBLIC_URL, 'http://localhost:8080')
  assert.equal(demo.env.CAPACITYLENS_DB, '/app/backend/tmp/demo-l0-abc123/.demo.db')
  assert.equal(demo.env.CAPACITYLENS_CREATE_ADMIN_ADMIN, '1')
  assert.equal(demo.env.CAPACITYLENS_BACKUP_DIR, '')
  assert.equal(demo.env.CAPACITYLENS_MAIL_HOST, '')
  assert.ok(demo.env.APP_KEY.length >= 32)
})

test('demo mode refuses to run when a persistent database path is configured', () => {
  assert.throws(
    () => buildDemoEnvironment({ CAPACITYLENS_DB: '/data/capacitylens.db' }, '/app/backend'),
    /Refusing CAPACITYLENS_DEMO=1/
  )
})
