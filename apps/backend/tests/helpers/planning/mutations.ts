import { randomUUID } from 'node:crypto'
import type { ApiClient, ApiRequest } from '@japa/api-client'
import { companyId } from '#tests/helpers/planning/functional_helpers'
import { signedInAs } from '#tests/helpers/authenticated_data_fixture'
import type User from '#models/user'

/** The company a planning test writes to when it means some company other than its own. */
export const otherCompanyId = 'a-loft'

/** One planning mutation request body: a fresh mutation id, the revision it builds on and its intent. */
export const mutationInput = (baseRevision: number, intent: Record<string, unknown>) => ({
  mutationId: randomUUID(),
  baseRevision,
  intent,
})

/** Sends one planning mutation to the test company as `cookie`. */
export function mutate(client: ApiClient, cookie: User, revision: number, intent: object) {
  return signedInAs<ApiRequest>(client.visit('api.planning_mutations.store', { companyId }), cookie)
    .json(mutationInput(revision, intent as Record<string, unknown>))
    .send()
}

/** The framework's validation answer: one entry per refused field. */
export const validationErrors = (response: { body(): unknown }) =>
  (response.body() as { errors?: Array<{ message: string }> }).errors

/** Reads a success answer inside its `data` envelope and a refusal's first error entry. */
export const replyBody = (response: { body(): unknown; status(): number }) =>
  (response.status() < 300
    ? (response.body() as { data: unknown }).data
    : (response.body() as { errors: unknown[] }).errors[0]) as {
    code: string
    revision: number
    status?: string
    mutationId?: string
    message?: string
  }
