import { CalendarOff } from 'lucide-react'

import { m } from '@/i18n'
import { formatDayMonthRange } from '@/lib/dateDisplay'
import { useDateStyle } from '@/store/useDateStyle'
import { resolveTimeOffTypeLabel } from '@/lib/metadata'

import type {
  PersonScheduleAllocationEntry,
  PersonScheduleEntry as PersonScheduleEntryModel,
  PersonScheduleTimeOffEntry,
} from './personScheduleTypes'
import { roundToHundredths } from '@/lib/numberDisplay'

interface PersonScheduleEntryProps {
  entry: PersonScheduleEntryModel
}

function EntryNote({ note }: { note: string }) {
  return (
    <p className="mt-3 whitespace-pre-wrap break-words border-t border-line pt-3 text-sm text-muted-foreground">
      {note}
    </p>
  )
}

function AllocationEntry({ entry }: { entry: PersonScheduleAllocationEntry }) {
  const dateStyle = useDateStyle()
  const attribution = [entry.project, entry.client].filter(Boolean).join(' · ')
  return (
    <>
      <div className="flex min-w-0 items-start gap-2">
        <span
          aria-hidden="true"
          data-testid="person-schedule-colour"
          className="mt-1.5 size-2.5 shrink-0 rounded-full ring-1 ring-inset ring-black/10"
          style={{ backgroundColor: entry.color }}
        />
        <div className="min-w-0">
          <h3 className="break-words font-semibold text-foreground">{entry.activity}</h3>
          {attribution && (
            <p className="break-words text-sm text-muted-foreground">{attribution}</p>
          )}
        </div>
      </div>
      <p className="mt-2 break-words text-sm text-muted-foreground">
        {formatDayMonthRange(entry.startDate, entry.endDate, dateStyle)}
        {entry.hoursPerDay === undefined
          ? ''
          : m.scheduler_bar_pop_hours({ hours: roundToHundredths(entry.hoursPerDay) })}
      </p>
      {entry.task && <p className="mt-3 break-words text-sm text-muted-foreground">{entry.task}</p>}
      {entry.note && <EntryNote note={entry.note} />}
    </>
  )
}

function TimeOffEntry({ entry }: { entry: PersonScheduleTimeOffEntry }) {
  const dateStyle = useDateStyle()
  return (
    <>
      <div className="flex items-start gap-2">
        <CalendarOff aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <h3 className="font-semibold text-foreground">{resolveTimeOffTypeLabel(entry.type)}</h3>
      </div>
      <p className="mt-2 break-words text-sm text-muted-foreground">
        {formatDayMonthRange(entry.startDate, entry.endDate, dateStyle)}
      </p>
      {entry.note && <EntryNote note={entry.note} />}
    </>
  )
}

/** Shows one dated allocation or time-off entry in a person schedule. */
export function PersonScheduleEntry({ entry }: PersonScheduleEntryProps) {
  return (
    <li
      data-testid="person-schedule-entry"
      data-entry-id={entry.key}
      data-entry-kind={entry.kind}
      className="rounded-md border bg-card p-4"
    >
      {entry.kind === 'allocation' ? (
        <AllocationEntry entry={entry} />
      ) : (
        <TimeOffEntry entry={entry} />
      )}
    </li>
  )
}
