import { Agent, createServer, request as forward } from 'node:http'
import type { ClientRequest, IncomingMessage, ServerResponse } from 'node:http'

type Exchange = { method: string; path: string }

/** The header naming the test a request belongs to; the proxy removes it before forwarding. */
export const TEST_TOKEN_HEADER = 'x-capacitylens-e2e-test'

/** Matches a request the proxy should hold, by method and path. */
export type RequestMatch = (method: string, path: string) => boolean

/** A request the proxy will hold before forwarding, and how it went. */
export interface HeldRequest {
  /** Resolves once a matching request has arrived and is being held. */
  held: Promise<void>
  /** Resolves with the server's status once the held request has been forwarded and answered. */
  answered: Promise<number>
}

/** A loopback reverse proxy that knows which requests are still in flight. */
export interface DrainProxy {
  port: number
  /** Send requests to this loopback port from now on. */
  forwardTo: (port: number) => void
  /**
   * Make `token` the current test's. From the first call on, a request is forwarded only when its
   * `TEST_TOKEN_HEADER` names the current test; any other is refused with 409 and never reaches
   * the server.
   */
  setTestToken: (token: string) => void
  /** The requests that have arrived and are not yet finished on both sides. */
  inFlight: () => Exchange[]
  /**
   * Resolves once no request is in flight.
   * @throws When requests are still in flight after `timeoutMs`, naming each one.
   */
  waitForDrain: (timeoutMs: number) => Promise<void>
  /** Hold the next matching request for `delayMs` before forwarding it. */
  holdNext: (match: RequestMatch, delayMs: number) => HeldRequest
  close: () => Promise<void>
}

type PendingHold = {
  match: RequestMatch
  delayMs: number
  held: () => void
  answered: (status: number) => void
}

/**
 * Start a proxy on a free loopback port in front of one worker's API.
 *
 * A request counts as in flight from its arrival until the server's response has ended and the
 * browser's response has finished or closed. A browser that goes away does not end the count: the
 * request is still forwarded once its body has arrived, and the server's response is read to its
 * end, so a handler the server is still running holds the count. Headers, including Host, Origin
 * and cookies, and bodies pass through unchanged, except the test token header.
 *
 * The count covers requests that have arrived. A request whose bytes are still on their way, or
 * still unparsed in a socket buffer, is not counted yet; the test token refuses it instead.
 */
export async function startDrainProxy(): Promise<DrainProxy> {
  const agent = new Agent({ keepAlive: true })
  const inFlight = new Map<symbol, Exchange>()
  const holds: PendingHold[] = []
  let upstreamPort: number | undefined
  let currentToken: string | undefined

  function relay(request: IncomingMessage, response: ServerResponse) {
    // Before the first test there is no token; only the worker's own start-up requests arrive.
    if (currentToken !== undefined && request.headers[TEST_TOKEN_HEADER] !== currentToken) {
      response
        .writeHead(409, { 'content-type': 'application/json', 'connection': 'close' })
        .end('{"error":"This request belongs to an earlier test."}')
      return
    }
    const key = Symbol(request.url)
    const exchange = { method: request.method ?? 'GET', path: request.url ?? '/' }
    inFlight.set(key, exchange)
    let serverDone = false
    let browserDone = false
    let isEventStream = false
    let upstream: IncomingMessage | undefined
    let outgoingRequest: ClientRequest | undefined
    const settle = () => {
      if (serverDone && browserDone) inFlight.delete(key)
    }
    response.once('close', () => {
      browserDone = true
      if (isEventStream) {
        // Long-lived SSE streams stay open until the upstream socket closes; tear down the
        // upstream request when the browser leaves so the server cleans up its subscriber.
        outgoingRequest?.destroy()
        settle()
        return
      }
      // Keep reading a response nobody receives, so the count ends when the server's does. The
      // unpipe comes first: unpiping pauses the source, which would undo the resume.
      upstream?.unpipe(response)
      upstream?.resume()
      settle()
    })
    const index = holds.findIndex((hold) => hold.match(exchange.method, exchange.path))
    const hold = index === -1 ? undefined : holds.splice(index, 1)[0]

    const forwardedHeaders = { ...request.headers }
    delete forwardedHeaders[TEST_TOKEN_HEADER]
    const chunks: Buffer[] = []
    request.on('data', (chunk: Buffer) => chunks.push(chunk))
    request.once('end', () => {
      const send = () => {
        if (upstreamPort === undefined) {
          serverDone = true
          hold?.answered(0)
          if (!browserDone) response.writeHead(503).end('The drain proxy has no server yet.')
          return settle()
        }
        const outgoing = forward(
          {
            agent,
            host: '127.0.0.1',
            port: upstreamPort,
            method: exchange.method,
            path: exchange.path,
            headers: forwardedHeaders,
          },
          (answer) => {
            upstream = answer
            const contentType = answer.headers['content-type']
            isEventStream =
              typeof contentType === 'string' && contentType.startsWith('text/event-stream')
            hold?.answered(answer.statusCode ?? 0)
            if (browserDone) {
              if (isEventStream) outgoing.destroy()
              else answer.resume()
            } else {
              response.writeHead(answer.statusCode ?? 502, answer.rawHeaders)
              answer.pipe(response)
            }
          }
        )
        outgoingRequest = outgoing
        outgoing.once('close', () => {
          serverDone = true
          settle()
        })
        outgoing.once('error', (error) => {
          hold?.answered(0)
          if (browserDone) return
          if (response.headersSent) return response.destroy(error)
          response
            .writeHead(502, { 'content-type': 'text/plain' })
            .end(`The drain proxy could not reach the server: ${error.message}`)
        })
        outgoing.end(Buffer.concat(chunks))
      }
      if (!hold) return send()
      hold.held()
      setTimeout(send, hold.delayMs)
    })
    // A request whose body never fully arrived is never forwarded, so the server never saw it.
    request.once('close', () => {
      if (request.complete) return
      serverDone = true
      hold?.answered(0)
      settle()
    })
  }

  const server = createServer(relay)
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolveListen)
  })
  const address = server.address()
  if (typeof address !== 'object' || !address) throw new Error('The drain proxy has no port.')

  return {
    port: address.port,
    forwardTo(port) {
      upstreamPort = port
    },
    setTestToken(token) {
      currentToken = token
    },
    inFlight: () => [...inFlight.values()],
    async waitForDrain(timeoutMs) {
      // Let the parser deliver any request already in a socket buffer, so it is counted or refused.
      await new Promise((resolveTurn) => setImmediate(resolveTurn))
      const deadline = Date.now() + timeoutMs
      while (inFlight.size > 0) {
        if (Date.now() >= deadline) {
          const stuck = [...inFlight.values()].map(({ method, path }) => `${method} ${path}`)
          throw new Error(
            `${stuck.length} request(s) still in flight after ${timeoutMs} ms: ${stuck.join(', ')}.`
          )
        }
        await new Promise((resolveWait) => setTimeout(resolveWait, 10))
      }
    },
    holdNext(match, delayMs) {
      let markHeld = () => {}
      let markAnswered: (status: number) => void = () => {}
      const held = new Promise<void>((resolveHeld) => (markHeld = resolveHeld))
      const answered = new Promise<number>((resolveAnswer) => (markAnswered = resolveAnswer))
      holds.push({ match, delayMs, held: markHeld, answered: markAnswered })
      return { held, answered }
    },
    async close() {
      server.closeAllConnections()
      await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
      agent.destroy()
    },
  }
}
