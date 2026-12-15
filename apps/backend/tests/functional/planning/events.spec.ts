import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  configureAuth,
  loginAsMember,
  newAllocation,
  resetPlanningFixture,
  signIn,
} from '#tests/helpers/planning/functional_helpers'
import { withSessionCookie } from '#tests/helpers/authenticated_data_fixture'
import { sessionCookieHeader } from '#tests/helpers/identities'
import app from '@adonisjs/core/services/app'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { firstError } from '#tests/helpers/http_errors'

test.group('planning revision event stream', (group) => {
  const eventsUrl = (id: string) =>
    `http://127.0.0.1:${process.env.CAPACITYLENS_TEST_HTTP_PORT}/api/v1/companies/${id}/planning/events`

  async function readNextEvent(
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

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })
  group.each.teardown(async () => {
    const planningEvents = await app.container.make(PlanningEventsService)
    planningEvents.closeAll()
  })

  test('refuses unauthenticated, foreign-company and view-as callers', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const anonymous = await client.visit('api.planning_events.show', { companyId }).send()
    anonymous.assertStatus(401)

    const member = await signIn(client, 'editor')
    const foreign = await withSessionCookie(
      client.visit('api.planning_events.show', { companyId: 'a-loft' }),
      member.cookie
    ).send()
    foreign.assertStatus(403)
    assert.equal(firstError(foreign).code, 'E_ACCOUNT_MEMBERSHIP_LOST')

    const owner = await signIn(client)
    const target = await loginAsMember('viewer')
    const started = await withSessionCookie(
      client.visit('api.masquerade.store', { companyId }),
      owner.cookie
    )
      .json({ targetUserId: target.userId })
      .send()
    started.assertStatus(200)

    const masked = await withSessionCookie(
      client.visit('api.planning_events.show', { companyId }),
      owner.cookie
    ).send()
    masked.assertStatus(403)
  })

  test('streams the initial revision, broadcasts committed writes and cleans up on close', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await signIn(client)
    const controller = new AbortController()
    cleanup(() => controller.abort())

    const response = await fetch(eventsUrl(companyId), {
      headers: {
        'cookie': sessionCookieHeader(cookie),
        'sec-fetch-site': 'same-origin',
      },
      signal: controller.signal,
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'text/event-stream; charset=utf-8')
    assert.include(response.headers.get('cache-control') ?? '', 'no-store')
    assert.equal(response.headers.get('x-accel-buffering'), 'no')
    assert.exists(response.body)

    const reader = response.body!.getReader()
    const buffer = { text: '' }
    const planningEvents = await app.container.make(PlanningEventsService)
    const initial = await readNextEvent(reader, buffer)
    assert.equal(initial, 'event: revision\ndata: {"revision":0}')
    assert.equal(planningEvents.subscriberCount(companyId), 1)

    // A refused write rolls back and emits nothing.
    const refused = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId }),
      cookie
    )
      .json({
        mutationId: randomUUID(),
        intent: { operation: 'allocation.delete', id: 'no-such-allocation' },
      })
      .send()
    refused.assertStatus(422)

    // A committed write broadcasts the new revision immediately after commit.
    const allocation = newAllocation(await readState(companyId, true))
    const committed = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId }),
      cookie
    )
      .json({
        mutationId: randomUUID(),
        intent: { operation: 'allocation.create', allocation },
      })
      .send()
    committed.assertStatus(200)
    assert.equal(committed.body().data.revision, 1)

    const next = await readNextEvent(reader, buffer)
    assert.equal(next, 'event: revision\ndata: {"revision":1}')

    // Closing the stream unsubscribes the listener cleanly.
    await reader.cancel()
    controller.abort()
    const deadline = Date.now() + 2_000
    while (planningEvents.subscriberCount(companyId) > 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    assert.equal(planningEvents.subscriberCount(companyId), 0)
  })

  test('does not broadcast when a transaction rolls back after advancing revision, and closes streams on logout and masquerade', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const owner = await signIn(client)
    const target = await loginAsMember('viewer')
    const controller = new AbortController()
    cleanup(() => controller.abort())

    const response = await fetch(eventsUrl(companyId), {
      headers: {
        'cookie': sessionCookieHeader(owner.cookie),
        'sec-fetch-site': 'same-origin',
      },
      signal: controller.signal,
    })
    assert.equal(response.status, 200)

    const reader = response.body!.getReader()
    const buffer = { text: '' }
    const planningEvents = await app.container.make(PlanningEventsService)
    const planningRevisions = await app.container.make(PlanningRevisionService)

    assert.equal(await readNextEvent(reader, buffer), 'event: revision\ndata: {"revision":0}')
    assert.equal(planningEvents.subscriberCount(companyId), 1)

    // Roll back a transaction AFTER advancing the revision: nothing must be broadcast.
    await assert.rejects(async () => {
      await db.transaction(async (trx) => {
        await planningRevisions.advancePlanningRevision(trx, companyId)
        throw new Error('forced rollback')
      })
    }, /forced rollback/)

    // A subsequent real commit still broadcasts revision 1 (not 2).
    const allocation = newAllocation(await readState(companyId, true))
    const committed = await withSessionCookie(
      client.visit('api.planning_mutations.store', { companyId }),
      owner.cookie
    )
      .json({
        mutationId: randomUUID(),
        intent: { operation: 'allocation.create', allocation },
      })
      .send()
    committed.assertStatus(200)
    assert.equal(await readNextEvent(reader, buffer), 'event: revision\ndata: {"revision":1}')

    // Starting masquerade closes the actor's active SSE stream immediately.
    const started = await withSessionCookie(
      client.visit('api.masquerade.store', { companyId }),
      owner.cookie
    )
      .json({ targetUserId: target.userId })
      .send()
    started.assertStatus(200)

    const ended = await reader.read()
    assert.isTrue(ended.done)
    assert.equal(planningEvents.subscriberCount(companyId), 0)

    // Re-open with a fresh editor session and verify logout closes the stream immediately.
    const editor = await signIn(client, 'editor')
    const editorController = new AbortController()
    cleanup(() => editorController.abort())
    const editorRes = await fetch(eventsUrl(companyId), {
      headers: {
        'cookie': sessionCookieHeader(editor.cookie),
        'sec-fetch-site': 'same-origin',
      },
      signal: editorController.signal,
    })
    assert.equal(editorRes.status, 200)
    const editorReader = editorRes.body!.getReader()
    const editorBuffer = { text: '' }
    assert.equal(
      await readNextEvent(editorReader, editorBuffer),
      'event: revision\ndata: {"revision":1}'
    )
    assert.equal(planningEvents.subscriberCount(companyId), 1)

    const loggedOut = await withSessionCookie(
      client.visit('api.session.destroy'),
      editor.cookie
    ).send()
    loggedOut.assertStatus(200)

    const editorEnded = await editorReader.read()
    assert.isTrue(editorEnded.done)
    assert.equal(planningEvents.subscriberCount(companyId), 0)
  })
})
