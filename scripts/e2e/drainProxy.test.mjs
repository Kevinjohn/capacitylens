import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { once } from 'node:events'
import test from 'node:test'
import { startDrainProxy, TEST_TOKEN_HEADER } from '../../e2e/drainProxy.ts'

/**
 * A loopback API whose handler for `/slow` runs until the test releases it, and whose `/partial`
 * handler sends part of its body, then waits for the same release before ending it.
 */
async function withApi(run) {
  let releaseSlow = () => {}
  let enteredSlow = () => {}
  const entered = new Promise((resolve) => (enteredSlow = resolve))
  const seen = []
  const server = createServer(async (incoming, response) => {
    const chunks = []
    for await (const chunk of incoming) chunks.push(chunk)
    seen.push({
      method: incoming.method,
      path: incoming.url,
      headers: incoming.headers,
      body: Buffer.concat(chunks).toString('utf8'),
    })
    if (incoming.url === '/events') {
      response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8' })
      response.write('event: revision\ndata: {"revision":1}\n\n')
      incoming.once('close', () => {
        if (!response.writableEnded) response.end()
      })
      return
    }
    if (incoming.url === '/partial') {
      response.writeHead(200, { 'content-type': 'text/plain' })
      response.write('first part')
      enteredSlow()
      await new Promise((resolve) => (releaseSlow = resolve))
      response.end('last part')
      return
    }
    if (incoming.url === '/slow') {
      enteredSlow()
      await new Promise((resolve) => (releaseSlow = resolve))
    }
    response.writeHead(201, [
      'content-type',
      'application/json',
      'set-cookie',
      'a=1',
      'set-cookie',
      'b=2',
    ])
    response.end('{"answered":true}')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const proxy = await startDrainProxy()
  proxy.forwardTo(server.address().port)
  try {
    await run({ proxy, entered, release: () => releaseSlow(), seen })
  } finally {
    releaseSlow()
    await proxy.close()
    server.closeAllConnections()
    server.close()
  }
}

test('requests, bodies, Origin, Host and every cookie pass through unchanged', async () => {
  await withApi(async ({ proxy, seen }) => {
    const proxyOrigin = `http://localhost:${proxy.port}`
    const response = await fetch(`${proxyOrigin}/api/v1/thing`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'origin': proxyOrigin, 'cookie': 'session=x' },
      body: '{"name":"Wayne"}',
    })
    assert.equal(response.status, 201)
    assert.deepEqual(await response.json(), { answered: true })
    assert.equal(seen[0].method, 'POST')
    assert.equal(seen[0].path, '/api/v1/thing')
    assert.deepEqual(response.headers.getSetCookie(), ['a=1', 'b=2'])
    assert.equal(seen[0].body, '{"name":"Wayne"}')
    assert.equal(seen[0].headers.origin, proxyOrigin)
    assert.equal(seen[0].headers.host, `localhost:${proxy.port}`)
    assert.equal(seen[0].headers.cookie, 'session=x')
    await proxy.waitForDrain(1_000)
  })
})

test('a handler still running after its client left holds the drain until it answers', async () => {
  await withApi(async ({ proxy, entered, release }) => {
    const client = request(`http://127.0.0.1:${proxy.port}/slow`, { method: 'POST' })
    client.on('error', () => {})
    client.end('{}')
    await entered
    const closed = new Promise((resolve) => client.once('close', resolve))
    client.destroy()
    await closed
    await assert.rejects(
      proxy.waitForDrain(200),
      /1 request\(s\) still in flight after 200 ms: POST \/slow\./
    )
    release()
    await proxy.waitForDrain(2_000)
    assert.deepEqual(proxy.inFlight(), [])
  })
})

test('a held request is forwarded after its client left, and the drain waits for it', async () => {
  await withApi(async ({ proxy, seen }) => {
    const hold = proxy.holdNext((method, path) => method === 'PUT' && path === '/held', 300)
    const client = request(`http://127.0.0.1:${proxy.port}/held`, { method: 'PUT' })
    client.on('error', () => {})
    client.end('kept')
    await hold.held
    client.destroy()
    assert.equal(seen.length, 0, 'the server has not seen the held request yet')
    await assert.rejects(proxy.waitForDrain(100), /PUT \/held/)
    await proxy.waitForDrain(2_000)
    assert.equal(await hold.answered, 201)
    assert.equal(seen[0].body, 'kept')
  })
})

test('a browser leaving in the middle of a response body does not hold the drain', async () => {
  await withApi(async ({ proxy, entered, release }) => {
    const client = request(`http://127.0.0.1:${proxy.port}/partial`)
    client.on('error', () => {})
    const answer = new Promise((resolve) => client.once('response', resolve))
    client.end()
    const response = await answer
    await new Promise((resolve) => response.once('data', resolve))
    await entered
    const closed = new Promise((resolve) => client.once('close', resolve))
    client.destroy()
    await closed
    await assert.rejects(proxy.waitForDrain(100), /GET \/partial/)
    release()
    await proxy.waitForDrain(2_000)
  })
})

test('after a reset, a request carrying an earlier test’s token is refused and never forwarded', async () => {
  await withApi(async ({ proxy, seen }) => {
    const send = (token) =>
      fetch(`http://127.0.0.1:${proxy.port}/api/v1/thing`, {
        headers: token === undefined ? {} : { [TEST_TOKEN_HEADER]: token },
      })
    assert.equal((await send(undefined)).status, 201, 'start-up requests come before any test')
    proxy.setTestToken('first-test')
    assert.equal((await send('first-test')).status, 201)
    assert.equal(seen.at(-1).headers[TEST_TOKEN_HEADER], undefined, 'the token is not forwarded')
    proxy.setTestToken('second-test')
    const forwarded = seen.length
    for (const stale of ['first-test', undefined]) {
      const refused = await send(stale)
      assert.equal(refused.status, 409, String(stale))
      assert.deepEqual(await refused.json(), {
        error: 'This request belongs to an earlier test.',
      })
    }
    assert.equal(seen.length, forwarded, 'the server never saw a refused request')
    assert.equal((await send('second-test')).status, 201)
    await proxy.waitForDrain(1_000)
  })
})

test('a browser closing an SSE event stream tears down the upstream stream so drain succeeds', async () => {
  await withApi(async ({ proxy }) => {
    const client = request(`http://127.0.0.1:${proxy.port}/events`)
    client.on('error', () => {})
    const answer = new Promise((resolve) => client.once('response', resolve))
    client.end()
    const response = await answer
    await new Promise((resolve) => response.once('data', resolve))
    assert.equal(proxy.inFlight().length, 1)
    const closed = new Promise((resolve) => client.once('close', resolve))
    client.destroy()
    await closed
    await proxy.waitForDrain(1_000)
    assert.deepEqual(proxy.inFlight(), [])
  })
})
