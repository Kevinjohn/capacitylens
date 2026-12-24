import { useId, useRef, useState } from 'react'
import { m } from '@/i18n'
import { resolveTimeZoneOptionLabel } from '@/lib/timezones'
import {
  MAX_NAME_LENGTH,
  countUnicodeCharacters,
  normalizeUserText,
  parseUserName,
} from '@capacitylens/shared/lib/strings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SettingsSection } from './SettingsSection'
import type { Company } from '@capacitylens/shared/types/entities'
import type { UpdateSetting } from './useSettingsViewModel'

type SettingsCompanyOptionsProps = {
  companyName: Company['name']
  updatedAt: Company['updatedAt']
  weekStartsOn: NonNullable<Company['weekStartsOn']>
  timezone: NonNullable<Company['timezone']>
  canEdit: boolean
  updateSetting: UpdateSetting
}

/** Lets Editors and higher rename the company and shows its fixed calendar conventions. */
export function SettingsCompanyOptions({
  companyName,
  updatedAt,
  weekStartsOn,
  timezone,
  canEdit,
  updateSetting,
}: SettingsCompanyOptionsProps) {
  const nameErrorId = useId()
  const nameInputRef = useRef<HTMLInputElement>(null)
  // The typed name, with the stored name and company timestamp from when typing began.
  const [draft, setDraft] = useState<{
    text: string
    replaces: string
    updatedAt: string | undefined
  } | null>(null)
  const [saving, setSaving] = useState(false)
  // The edit ends once the stored name is the typed one: saved, or typed back.
  if (draft?.text === companyName) setDraft(null)
  const name = draft?.text ?? companyName
  const canonicalName = parseUserName(name)
  const hasNameChange = canonicalName !== null && canonicalName !== companyName
  const nameError =
    canonicalName === null && name !== companyName
      ? !name.trim()
        ? m.validation_name_required()
        : countUnicodeCharacters(normalizeUserText(name)) > MAX_NAME_LENGTH
          ? m.validation_text_too_long()
          : m.validation_text_invalid()
      : null

  const saveName = async () => {
    if (!draft || !hasNameChange || saving) return
    setSaving(true)
    try {
      const retryUpdatedAt = await updateSetting({ name: canonicalName }, draft.updatedAt)
      setDraft({ ...draft, text: canonicalName, updatedAt: retryUpdatedAt })
    } finally {
      setSaving(false)
      // Saving disables, then removes, the Save button; return focus to the field it came from.
      const input = nameInputRef.current
      const focused = document.activeElement
      if (input && (!focused || focused === document.body || input.form?.contains(focused))) {
        input.focus()
      }
    }
  }

  const weekStartLabel =
    weekStartsOn === 0 ? m.settings_week_start_sunday() : m.settings_week_start_monday()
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
          <tr>
            <th scope="row" className="py-1 pr-4 text-left font-medium text-muted-foreground">
              {m.settings_company_name_label()}
            </th>
            <td className="py-1 text-right text-ink">
              {canEdit ? (
                <form
                  className="flex flex-col items-end gap-2 sm:flex-row sm:justify-end"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void saveName()
                  }}
                >
                  <Input
                    ref={nameInputRef}
                    aria-label={m.settings_company_name_label()}
                    className="text-left sm:max-w-xs"
                    value={name}
                    readOnly={saving}
                    aria-invalid={nameError !== null || undefined}
                    aria-describedby={nameError ? nameErrorId : undefined}
                    onChange={(event) =>
                      setDraft({
                        ...(draft ?? { replaces: companyName, updatedAt }),
                        text: event.currentTarget.value,
                      })
                    }
                  />
                  {hasNameChange && (
                    <Button type="submit" disabled={saving}>
                      {saving ? m.settings_company_name_saving() : m.settings_company_name_save()}
                    </Button>
                  )}
                  {/* Always rendered so screen readers announce the text; out of flow while empty. */}
                  <p role="status" className="text-sm text-muted-foreground empty:absolute">
                    {draft && draft.replaces !== companyName
                      ? m.settings_company_name_current({ name: companyName })
                      : null}
                  </p>
                  {nameError && (
                    <p id={nameErrorId} role="alert" className="text-sm text-destructive">
                      {nameError}
                    </p>
                  )}
                </form>
              ) : (
                companyName
              )}
            </td>
          </tr>
          {[
            [m.settings_week_start_label(), weekStartLabel],
            [m.settings_timezone_label(), resolveTimeZoneOptionLabel(timezone)],
          ].map(([label, value]) => (
            <tr key={label}>
              <th scope="row" className="py-1 pr-4 text-left font-medium text-muted-foreground">
                {label}
              </th>
              <td className="py-1 text-right text-ink">{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </SettingsSection>
  )
}
