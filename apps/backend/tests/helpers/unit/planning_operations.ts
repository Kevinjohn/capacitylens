import type { AppDataKey } from '@capacitylens/shared/types/entities'
import type { WrittenRow } from '#services/planning/writer'
import { planningMutationValidator } from '#validators/planning'

/** One written row of `entity` with the given before and after fields. */
export const writtenRows = (
  entity: AppDataKey,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null
): WrittenRow[] =>
  [
    {
      entity,
      id: 'row-1',
      before: before && { id: 'row-1', ...before },
      after: after && { id: 'row-1', ...after },
    },
  ] as unknown as WrittenRow[]

/** Validates a mutation body beside the route's company, as the action does. */
export function validateMutation(body: object) {
  return planningMutationValidator.validate({ ...body, params: { companyId: 'a-studio' } })
}
