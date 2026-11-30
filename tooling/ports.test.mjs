import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PORT_LANE_CEILING,
  portsForPortLane,
  reservationCeiling,
  resolvePortLane,
  soloShare,
  testShare,
} from './ports.mjs'

test('port lane 0 reproduces the ports this repository bound before port lanes existed', () => {
  assert.deepEqual(portsForPortLane(0), {
    web: 5173,
    dbWeb: 5273,
    authWeb: 5373,
    dbApi: 8787,
    authApi: 8887,
    testHttp: 8987,
    preview: 4173,
    docsDev: 5900,
    docsPreview: 5910,
  })
})

test('no two services share a port anywhere in the port lane range', () => {
  const seen = new Map()
  const claim = (port, owner) => {
    assert.equal(
      seen.get(port),
      undefined,
      `${port} is claimed by both ${seen.get(port)} and ${owner}`
    )
    seen.set(port, owner)
  }
  for (let portLane = 0; portLane < PORT_LANE_CEILING; portLane += 1) {
    for (const [service, port] of Object.entries(portsForPortLane(portLane)))
      claim(port, `${service} port lane ${portLane}`)
  }
})

test('a port lane outside the ceiling is rejected rather than silently wrapped', () => {
  assert.throws(() => portsForPortLane(PORT_LANE_CEILING), RangeError)
  assert.throws(() => portsForPortLane(-1), RangeError)
  assert.throws(() => portsForPortLane(1.5), RangeError)
})

test('the port lane comes from the environment, defaulting to 0 when nothing claimed one', () => {
  assert.equal(resolvePortLane({}), 0)
  assert.equal(resolvePortLane({ CAPACITYLENS_PORT_LANE: '' }), 0)
  assert.equal(resolvePortLane({ CAPACITYLENS_PORT_LANE: '7' }), 7)
  assert.throws(() => resolvePortLane({ CAPACITYLENS_PORT_LANE: 'ten' }), RangeError)
  assert.throws(() => resolvePortLane({ CAPACITYLENS_PORT_LANE: '10' }), RangeError)
})

test('a run outside a port lane gets the same ceiling a solo claim would', () => {
  assert.equal(testShare({}), reservationCeiling())
  assert.equal(testShare({ CAPACITYLENS_TEST_SHARE: '3' }), 3)
  assert.throws(() => testShare({ CAPACITYLENS_TEST_SHARE: '0' }), RangeError)
  assert.throws(() => testShare({ CAPACITYLENS_TEST_SHARE: '-2' }), RangeError)
})

test('the pool leaves a core for everything that is not a test worker, and never drops below one', () => {
  assert.equal(soloShare(10), 9)
  assert.equal(soloShare(1), 1)
  assert.equal(reservationCeiling(10), 5)
  assert.equal(reservationCeiling(1), 1)
})
