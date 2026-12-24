import type { AppData } from '@capacitylens/shared/types/entities'
import { SEED_TIMESTAMP, STUDIO } from '#database/seed_data/constants'

/** The seed time off and company closures. */
export function createSchedule(): Pick<AppData, 'timeOff' | 'closures'> {
  return {
    timeOff: [
      {
        id: 'to-tyler',
        companyId: STUDIO,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
        resourceId: 'r-tyler',
        startDate: '2026-06-10',
        endDate: '2026-06-12',
        type: 'holiday',
        note: 'Long weekend',
      },
    ],
    closures: [],
  }
}
