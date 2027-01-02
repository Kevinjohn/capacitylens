import { sessionCookieHeader } from '#tests/helpers/identities'

/** The planning event stream's address on the test server. */
export function planningEventsUrl(companyId: string) {
  return `http://127.0.0.1:${process.env.CAPACITYLENS_TEST_HTTP_PORT}/api/v1/companies/${companyId}/planning/events`
}

/** Reads the next frame of a planning event stream; `buffer` keeps what arrived after it. */
export async function readNextEvent(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  buffer: { text: string }
): Promise<string> {
  const decoder = new TextDecoder()
  while (!buffer.text.includes('\n\n')) {
    const chunk = await reader.read()
    if (chunk.done) throw new Error('SSE stream closed before next event arrived.')
    buffer.text += decoder.decode(chunk.value, { stream: true })
  }
  const boundary = buffer.text.indexOf('\n\n')
  const frame = buffer.text.slice(0, boundary)
  buffer.text = buffer.text.slice(boundary + 2)
  return frame
}

/**
 * Opens a company's planning event stream with a session cookie and reads its initial revision, so
 * the server has registered the subscriber when this returns.
 */
export async function openPlanningStream(
  cookie: string,
  companyId: string,
  cleanup: (callback: () => void) => void
) {
  const controller = new AbortController()
  cleanup(() => controller.abort())
  const response = await fetch(planningEventsUrl(companyId), {
    headers: { 'cookie': sessionCookieHeader(cookie), 'sec-fetch-site': 'same-origin' },
    signal: controller.signal,
  })
  if (response.status !== 200 || !response.body) {
    throw new Error(`Could not open the planning stream: ${response.status}`)
  }
  const reader = response.body.getReader()
  const buffer = { text: '' }
  await readNextEvent(reader, buffer)
  return {
    /** The revision of the next event. */
    async nextRevision() {
      const frame = await readNextEvent(reader, buffer)
      return (JSON.parse(frame.split('\ndata: ')[1]) as { revision: number }).revision
    },
    /** Resolves true when the server ends the stream, false when it sends another event first. */
    async ends() {
      const { done } = await reader.read()
      return done
    },
  }
}
