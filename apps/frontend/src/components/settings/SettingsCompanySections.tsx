import { useEffect, useId, useRef, useState } from 'react'
import {
  listSupportedLanguages,
  m,
  resolveLanguageOptionLabel,
  resolveSupportedLanguage,
} from '@/i18n'
import { resolveTimeZoneOptionLabel } from '@/lib/timezones'
import { resolveNameFailureMessage } from '@/lib/validation'
import { parseUserName } from '@capacitylens/shared/lib/strings'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SettingsSection } from './SettingsSection'
import type { Company, SupportedLanguage } from '@capacitylens/shared/types/entities'
import type { StoreState } from '@/store/useStore'

type UpdateSetting = (patch: Parameters<StoreState['updateCompany']>[1]) => Promise<void>

type SettingsCompanyOptionsProps = {
  companyName: Company['name']
  language: SupportedLanguage
  weekStartsOn: NonNullable<Company['weekStartsOn']>
  timezone: NonNullable<Company['timezone']>
  canEdit: boolean
  updateSetting: UpdateSetting
}

/** Lets Editors and higher update the company name and language, and shows fixed calendar conventions. */
export function SettingsCompanyOptions({
  companyName,
  language,
  weekStartsOn,
  timezone,
  canEdit,
  updateSetting,
}: SettingsCompanyOptionsProps) {
  const nameErrorId = useId()
  const nameInputRef = useRef<HTMLInputElement>(null)
  const languageSelectRef = useRef<HTMLSelectElement>(null)
  const restoreLanguageFocus = useRef(false)
  const [name, setName] = useState(companyName)
  const [shownName, setShownName] = useState(companyName)
  const [saving, setSaving] = useState(false)
  const [savingLanguage, setSavingLanguage] = useState(false)

  useEffect(() => {
    if (savingLanguage || !restoreLanguageFocus.current) return
    restoreLanguageFocus.current = false
    const select = languageSelectRef.current
    const focused = document.activeElement
    if (select && (!focused || focused === document.body)) {
      select.focus()
    }
  }, [savingLanguage])
  // A saved rename, Undo or another person's rename replaces the draft without remounting the
  // field, so keyboard focus stays where it was.
  if (shownName !== companyName) {
    setShownName(companyName)
    setName(companyName)
  }
  const canonicalName = parseUserName(name)
  const hasNameChange = canonicalName !== null && canonicalName !== companyName
  const nameError = name !== companyName ? resolveNameFailureMessage(name) : null

  const saveName = async () => {
    if (!hasNameChange || saving) return
    setSaving(true)
    try {
      await updateSetting({ name: canonicalName })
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

  const saveLanguage = async (next: SupportedLanguage) => {
    if (savingLanguage) return
    restoreLanguageFocus.current = document.activeElement === languageSelectRef.current
    setSavingLanguage(true)
    try {
      await updateSetting({ language: next })
    } finally {
      setSavingLanguage(false)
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
                    onChange={(event) => setName(event.currentTarget.value)}
                  />
                  {hasNameChange && (
                    <Button type="submit" disabled={saving}>
                      {saving ? m.settings_company_name_saving() : m.settings_company_name_save()}
                    </Button>
                  )}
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
          <tr>
            <th scope="row" className="py-1 pr-4 text-left font-medium text-muted-foreground">
              {m.settings_language_label()}
            </th>
            <td className="py-1 text-right text-ink">
              {canEdit ? (
                <select
                  ref={languageSelectRef}
                  aria-label={m.settings_language_label()}
                  value={language}
                  disabled={savingLanguage}
                  aria-busy={savingLanguage || undefined}
                  onChange={(event) => {
                    void saveLanguage(resolveSupportedLanguage(event.currentTarget.value))
                  }}
                  className="h-9 rounded-md border bg-surface px-3 text-sm disabled:cursor-not-allowed disabled:opacity-60 sm:max-w-xs"
                >
                  {listSupportedLanguages().map((locale) => (
                    <option key={locale} value={locale}>
                      {resolveLanguageOptionLabel(locale)}
                    </option>
                  ))}
                </select>
              ) : (
                resolveLanguageOptionLabel(resolveSupportedLanguage(language))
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
