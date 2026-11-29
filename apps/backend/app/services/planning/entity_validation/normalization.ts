import { normalizeWeekdays } from '@capacitylens/shared/lib/companyWorkingDays'
import { normalizeCodeName } from '@capacitylens/shared/domain/privateNames'
import { parseResourceAvatarUrl } from '@capacitylens/shared/domain/resourceAvatarUrl'
import type { ScopedEntityKey, Weekday } from '@capacitylens/shared/types/entities'

interface NormalizeValidWriteInput {
  table: ScopedEntityKey
  candidate: Record<string, unknown>
  /** The caller cannot see this stored private row's names, so they stay as stored. */
  restrictedPrivateRow: boolean
}

/** Canonicalize only values that already passed strict ordinary-write validation, by table. */
export function normalizeValidWrite({
  table,
  candidate,
  restrictedPrivateRow,
}: NormalizeValidWriteInput): void {
  if (table === 'resources') {
    if (candidate.avatarUrl !== null && candidate.avatarUrl !== undefined) {
      candidate.avatarUrl = parseResourceAvatarUrl(candidate.avatarUrl)
    }
    candidate.workingDays = normalizeWeekdays(candidate.workingDays as Weekday[])
    candidate.halfDays = normalizeWeekdays(candidate.halfDays as Weekday[])
    return
  }
  if (table !== 'clients' && table !== 'projects') return
  if (table === 'clients' && candidate.builtin !== true) delete candidate.builtin
  if (table === 'clients' && candidate.builtin === true) {
    delete candidate.isPrivate
    delete candidate.codeName
    return
  }
  if (restrictedPrivateRow) return
  if (candidate.isPrivate !== true) {
    delete candidate.isPrivate
    delete candidate.codeName
  } else {
    candidate.codeName = normalizeCodeName(candidate.codeName as string)
  }
}
