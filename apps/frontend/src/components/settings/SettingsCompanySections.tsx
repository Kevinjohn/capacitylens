import { useState } from 'react'
import { m } from '@/i18n'
import { resolveTimeZoneOptionLabel } from '@/lib/timezones'
import { SettingsSection } from './SettingsSection'
import type { Company } from '@capacitylens/shared/types/entities'
import type { StoreState } from '@/store/useStore'

type UpdateSetting = (patch: Parameters<StoreState['updateCompany']>[1]) => Promise<void>

type SettingsCompanyOptionsProps = {
  companyName: Company['name']
  weekStartsOn: NonNullable<Company['weekStartsOn']>
  timezone: NonNullable<Company['timezone']>
  canEdit: boolean
  updateSetting: UpdateSetting
}

/** Displays the company name and fixed calendar week/timezone convention. */
export function SettingsCompanyOptions({
  companyName,
  weekStartsOn,
  timezone,
  canEdit,
  updateSetting,
}: SettingsCompanyOptionsProps) {
  const [name, setName] = useState(companyName)
  const [saving, setSaving] = useState(false)

  const saveName = async () => {
    if (name === companyName || saving) return
    setSaving(true)
    try {
      await updateSetting({ name })
    } finally {
      setSaving(false)
    }
  }

  const weekStartLabel =
    weekStartsOn === 0 ? m.settings_week_start_sunday() : m.settings_week_start_monday()
  const rows = [
    [m.settings_company_name_label(), companyName],
    [m.settings_week_start_label(), weekStartLabel],
    [m.settings_timezone_label(), resolveTimeZoneOptionLabel(timezone)],
  ]
  return (
    <SettingsSection
      title={m.settings_company_options_heading()}
      description={m.settings_company_details_scope()}
      help={
        <>
          <p>{m.settings_company_options_help()}</p>
          <p>{m.settings_calendar_intro()}</p>
        </>
      }
      contentClassName="gap-0"
    >
      <table className="w-full table-fixed text-sm">
        <tbody className="divide-y divide-line">
          {rows.map(([label, value], index) => (
            <tr key={label}>
              <th scope="row" className="py-1 pr-4 text-left font-medium text-muted-foreground">
                {label}
              </th>
              <td className="py-1 text-right text-ink">
                {index === 0 && canEdit ? (
                  <form
                    className="flex flex-col items-end gap-2 sm:flex-row sm:justify-end"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void saveName()
                    }}
                  >
                    <input
                      aria-label={m.settings_company_name_label()}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-left text-ink sm:max-w-xs"
                      maxLength={100}
                      value={name}
                      disabled={saving}
                      onChange={(event) => setName(event.currentTarget.value)}
                    />
                    {name !== companyName && (
                      <button
                        type="submit"
                        className="h-9 rounded-md bg-primary px-3 text-primary-foreground disabled:opacity-50"
                        disabled={saving || name.trim().length === 0}
                      >
                        {saving ? m.settings_company_name_saving() : m.settings_company_name_save()}
                      </button>
                    )}
                  </form>
                ) : (
                  value
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </SettingsSection>
  )
}
