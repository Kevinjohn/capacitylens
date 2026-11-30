import { format } from 'date-fns/format'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { parseDate } from '@capacitylens/shared/lib/dateMath'
import type { ISODate, TimeOff } from '@capacitylens/shared/types/entities'
import { readActiveDateLocale, m } from '@/i18n'
import { formatScheduleDateRange } from '@/lib/dateDisplay'
import { useDateStyle } from '@/store/useDateStyle'
import type { TimeOffRepeatChoice } from './useTimeOffRepeat'
import type { Draft } from '@/store/useStore'
import { DateField, SelectField } from '@/components/common/ui'
import type { Option } from '@/components/common/ui'

type RepeatExpansion = { repeatUntil: ISODate; drafts: Draft<TimeOff>[] }

interface TimeOffRepeatFieldsProps {
  startDate: ISODate | ''
  repeat: TimeOffRepeatChoice
  repeatUntil: ISODate | ''
  repeatUntilMaximum: ISODate | undefined
  expansion: RepeatExpansion | null
  errorField: string | null
  errorId: string
  disabled: boolean
  onRepeatChange: (value: string) => void
  onRepeatUntilChange: (value: string) => void
}

function buildRepeatOptions(startDate: ISODate | ''): Option[] {
  const hasDate = isValidISODate(startDate)
  const day = hasDate ? Number(startDate.slice(8, 10)) : undefined
  const weekday = hasDate
    ? format(parseDate(startDate), 'EEEE', { locale: readActiveDateLocale() })
    : undefined
  return [
    { value: 'none', label: m.form_time_off_repeat_none() },
    { value: 'weekly', label: m.form_time_off_repeat_weekly() },
    { value: 'every-two-weeks', label: m.form_time_off_repeat_every_two_weeks() },
    { value: 'every-three-weeks', label: m.form_time_off_repeat_every_three_weeks() },
    { value: 'every-four-weeks', label: m.form_time_off_repeat_every_four_weeks() },
    {
      value: 'monthly-date',
      label: day
        ? m.form_time_off_repeat_monthly_date({ day })
        : m.form_time_off_repeat_monthly_date_fallback(),
    },
    {
      value: 'monthly-last-weekday',
      label: weekday
        ? m.form_time_off_repeat_monthly_last_weekday({ weekday })
        : m.form_time_off_repeat_monthly_last_weekday_fallback(),
    },
  ]
}

function TimeOffRepeatPreview({ expansion }: { expansion: RepeatExpansion }) {
  const dateStyle = useDateStyle()
  const finalDraft = expansion.drafts.at(-1) as (typeof expansion.drafts)[number]
  return (
    <div
      className="flex flex-col gap-1 text-xs text-muted-foreground"
      data-testid="timeoff-repeat-preview"
    >
      <p>
        {m.form_time_off_repeat_preview({
          count: expansion.drafts.length,
          range: formatScheduleDateRange(finalDraft.startDate, finalDraft.endDate, dateStyle),
        })}
      </p>
      <details data-testid="timeoff-repeat-ranges">
        <summary className="cursor-pointer">{m.form_time_off_repeat_show_dates()}</summary>
        <ol className="mt-1 list-decimal pl-5">
          {expansion.drafts.map((draft) => (
            <li key={draft.startDate}>
              {formatScheduleDateRange(draft.startDate, draft.endDate, dateStyle)}
            </li>
          ))}
        </ol>
      </details>
      <p>{m.form_time_off_repeat_independent_hint()}</p>
    </div>
  )
}

/** Shows repeat cadence, cutoff, and generated date preview for a new entry. */
export function TimeOffRepeatFields(props: TimeOffRepeatFieldsProps) {
  return (
    <>
      <SelectField
        label={m.form_time_off_repeat_label()}
        value={props.repeat}
        onChange={props.onRepeatChange}
        options={buildRepeatOptions(props.startDate)}
        invalid={props.errorField === 'repeat'}
        describedById={props.errorId}
        testId="timeoff-repeat"
        layout="label-control"
        disabled={props.disabled}
      />
      {props.repeat !== 'none' && (
        <>
          <DateField
            label={m.form_time_off_repeat_until_label()}
            value={props.repeatUntil}
            onChange={props.onRepeatUntilChange}
            required
            invalid={props.errorField === 'repeatUntil'}
            describedById={props.errorId}
            {...(props.startDate ? { min: props.startDate } : {})}
            {...(props.repeatUntilMaximum ? { max: props.repeatUntilMaximum } : {})}
            testId="timeoff-repeat-until"
            layout="label-control"
            disabled={props.disabled}
          />
          <p className="text-xs text-muted-foreground">{m.form_time_off_repeat_cutoff_hint()}</p>
        </>
      )}
      {props.expansion && <TimeOffRepeatPreview expansion={props.expansion} />}
    </>
  )
}
