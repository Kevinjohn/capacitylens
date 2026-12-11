import type { Route } from '@capacitylens/backend/registry'
import { requestApi } from '@/api/queryClient'
import { isRecord } from '@capacitylens/shared/lib/isRecord'

/** Which getting-started steps the active company has completed. */
export type GettingStartedSteps = Route.Response<'api.getting_started.show'>['data']['steps']

/** Company-scoped getting-started dismissal. Each call throws an `Error` when the server refuses it. */
export const gettingStartedApi = {
  /**
   * Reads whether the company dismissed getting started and which milestones it has reached.
   *
   * @throws An `Error` for a refused request or an off-spec body.
   */
  async read(
    companyId: string,
    signal?: AbortSignal
  ): Promise<Route.Response<'api.getting_started.show'>['data']> {
    const reply = await requestApi('api.getting_started.show', {
      params: { companyId },
      ...(signal ? { signal } : {}),
    })
    if (!reply.ok) throw new Error(`Getting started read failed (${reply.failure.status})`)
    const result: unknown = reply.data.data
    if (!isRecord(result) || typeof result.dismissed !== 'boolean') {
      throw new Error('Getting started response was invalid')
    }
    if (!isRecord(result.steps)) throw new Error('Getting started response was invalid')
    const { person, client, project, activity, scheduled } = result.steps
    if (
      typeof person !== 'boolean' ||
      typeof client !== 'boolean' ||
      typeof project !== 'boolean' ||
      typeof activity !== 'boolean' ||
      typeof scheduled !== 'boolean'
    ) {
      throw new Error('Getting started response was invalid')
    }
    const steps: GettingStartedSteps = { person, client, project, activity, scheduled }
    return { dismissed: result.dismissed, steps }
  },

  /**
   * Records that the company dismissed getting started.
   *
   * @throws An `Error` when the server refuses the change, with its `ApiFailure` as `cause`.
   */
  async dismiss(companyId: string): Promise<void> {
    const reply = await requestApi('api.getting_started.update', {
      params: { companyId },
      body: { dismissed: true },
    })
    if (!reply.ok) {
      throw new Error(`Getting started dismissal failed (${reply.failure.status})`, {
        cause: reply.failure,
      })
    }
  },

  /**
   * Records that the signed-in member dismissed the product orientation banner for a company.
   *
   * @throws An `Error` when the server refuses the change.
   */
  async dismissOrientation(companyId: string): Promise<void> {
    const reply = await requestApi('api.product_orientation.update', {
      params: { companyId },
      body: { dismissed: true },
    })
    if (!reply.ok) {
      throw new Error(`Product orientation dismissal failed (${reply.failure.status})`)
    }
  },
}
