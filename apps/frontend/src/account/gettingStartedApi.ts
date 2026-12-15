import type { Route } from '@capacitylens/backend/registry'
import { requestApi } from '@/api/queryClient'

/** Which getting-started steps the active company has completed. */
export type GettingStartedSteps = Route.Response<'api.getting_started.show'>['data']['steps']

/** Company-scoped getting-started dismissal. Each call throws an `Error` when the server refuses it. */
export const gettingStartedApi = {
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
