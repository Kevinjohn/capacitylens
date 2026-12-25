import { useEffect, useId, useRef, useState } from 'react'
import {
  listSupportedLanguages,
  m,
  resolveLanguageOptionLabel,
  resolveSupportedLanguage,
} from '@/i18n'
import { PasswordConfirmationDialog } from '@/auth/PasswordConfirmationDialog'
import { companyDataRequests } from '@/data/companyDataRequests'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { reloadPage } from '@/lib/reloadPage'
import { resolveTimeZoneOptionLabel } from '@/lib/timezones'
import { resolveNameFailureMessage } from '@/lib/validation'
import { runSuspendedReplacement } from '@/store/suspendedReplacement'
import { useStore } from '@/store/useStore'
import { parseUserName } from '@capacitylens/shared/lib/strings'
import { FormDialog } from '@/components/common/ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SettingsSection } from './SettingsSection'
import type { Company, SupportedLanguage } from '@capacitylens/shared/types/entities'
import type { StoreState } from '@/store/useStore'

type UpdateSetting = (patch: Parameters<StoreState['updateCompany']>[1]) => Promise<void>

type SettingsCompanyOptionsProps = {
  companyId: Company['id']
  companyName: Company['name']
  language: SupportedLanguage
  weekStartsOn: NonNullable<Company['weekStartsOn']>
  timezone: NonNullable<Company['timezone']>
  canEdit: boolean
  canChangeLanguage: boolean
  updateSetting: UpdateSetting
}

type LanguageConfirmation = {
  language: SupportedLanguage
  generation: number
}

/** Lets Editors and higher rename the company, Owners change its language with password proof, and shows fixed calendar conventions. */
export function SettingsCompanyOptions({
  companyId,
  companyName,
  language,
  weekStartsOn,
  timezone,
  canEdit,
  canChangeLanguage,
  updateSetting,
}: SettingsCompanyOptionsProps) {
  const nameErrorId = useId()
  const nameInputRef = useRef<HTMLInputElement>(null)
  const languageTriggerRef = useRef<HTMLButtonElement>(null)
  const restoreLanguageFocus = useRef(false)
  const languageGeneration = useRef(0)
  const languageInFlight = useRef(false)
  const reloadOnLeave = useRef(false)
  const setNotice = useStore((state) => state.setNotice)
  const [name, setName] = useState(companyName)
  const [shownName, setShownName] = useState(companyName)
  const [saving, setSaving] = useState(false)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [pendingLanguage, setPendingLanguage] = useState<LanguageConfirmation | null>(null)
  const [reloadRequiredMessage, setReloadRequiredMessage] = useState<string | null>(null)

  useEffect(() => {
    const generation = languageGeneration
    return () => {
      generation.current += 1
      if (reloadOnLeave.current) reloadPage()
    }
  }, [])

  useEffect(() => {
    if (
      savingLanguage ||
      pendingLanguage !== null ||
      reloadRequiredMessage !== null ||
      !restoreLanguageFocus.current
    ) {
      return
    }
    restoreLanguageFocus.current = false
    const trigger = languageTriggerRef.current
    const focused = document.activeElement
    if (
      trigger &&
      (!focused ||
        focused === document.body ||
        !document.contains(focused) ||
        focused.closest('[data-slot="select-content"]') !== null)
    ) {
      trigger.focus()
    }
  }, [pendingLanguage, reloadRequiredMessage, savingLanguage])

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

  const requestLanguageChange = (next: SupportedLanguage) => {
    if (
      !canChangeLanguage ||
      savingLanguage ||
      languageInFlight.current ||
      reloadOnLeave.current ||
      Object.is(next, language)
    ) {
      return
    }
    languageGeneration.current += 1
    restoreLanguageFocus.current = true
    setPendingLanguage({ language: next, generation: languageGeneration.current })
  }

  const confirmLanguageChange = async (
    targetLanguage: SupportedLanguage,
    confirmationId: string,
    submittedGeneration: number
  ) => {
    const isCurrent = () =>
      languageGeneration.current === submittedGeneration &&
      useStore.getState().activeCompanyId === companyId
    if (languageInFlight.current || !isCurrent()) return

    languageInFlight.current = true
    setPendingLanguage(null)
    setSavingLanguage(true)
    try {
      const outcome = await runSuspendedReplacement({
        send: () =>
          companyDataRequests.updateCompanyLanguage(companyId, targetLanguage, confirmationId),
        recovery: 'refresh',
      })
      if (outcome.kind === 'committed' || outcome.kind === 'uncertain') {
        if (outcome.reloadRequired) {
          if (!isCurrent()) {
            reloadPage()
            return
          }
          reloadOnLeave.current = true
          const message =
            outcome.kind === 'committed'
              ? m.settings_language_update_reload_required()
              : `${
                  outcome.failure.kind === 'status'
                    ? (outcome.failure.message ??
                      m.settings_archived_err_action({ status: outcome.failure.status }))
                    : resolveErrorMessage(outcome.failure.cause)
                } ${m.settings_language_update_uncertain()}`
          setReloadRequiredMessage(message)
          setNotice(message, outcome.kind === 'committed' ? 'warning' : 'error')
          return
        }
        if (!isCurrent()) return
        if (outcome.kind === 'uncertain') {
          const message =
            outcome.failure.kind === 'status'
              ? (outcome.failure.message ??
                m.settings_archived_err_action({ status: outcome.failure.status }))
              : resolveErrorMessage(outcome.failure.cause)
          setNotice(message, 'error')
        }
        return
      }
      if (!isCurrent()) return
      if (outcome.kind === 'blocked') {
        setNotice(m.data_import_blocked_unsynced(), 'error')
        return
      }
      if (outcome.kind === 'refused') {
        setNotice(
          outcome.message ?? m.settings_archived_err_action({ status: outcome.status }),
          'error'
        )
      }
    } finally {
      languageInFlight.current = false
      if (!reloadOnLeave.current && languageGeneration.current === submittedGeneration) {
        setSavingLanguage(false)
      }
    }
  }

  const resolvedLanguage = resolveSupportedLanguage(language)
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
              {canChangeLanguage ? (
                <Select
                  value={resolvedLanguage}
                  disabled={savingLanguage}
                  onValueChange={(value) => {
                    if (value === null) return
                    requestLanguageChange(resolveSupportedLanguage(value))
                  }}
                >
                  <SelectTrigger
                    ref={languageTriggerRef}
                    aria-label={m.settings_language_label()}
                    aria-busy={savingLanguage || undefined}
                    className="ml-auto w-full sm:max-w-xs"
                  >
                    <SelectValue>{resolveLanguageOptionLabel(resolvedLanguage)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {listSupportedLanguages().map((locale) => (
                      <SelectItem key={locale} value={locale}>
                        {resolveLanguageOptionLabel(locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                resolveLanguageOptionLabel(resolvedLanguage)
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
      {pendingLanguage !== null && (
        <PasswordConfirmationDialog
          key={pendingLanguage.generation}
          action="change-language"
          companyId={companyId}
          intent={{ language: pendingLanguage.language }}
          title={m.settings_language_confirm_title()}
          description={m.settings_language_confirm_body({
            language: resolveLanguageOptionLabel(pendingLanguage.language),
          })}
          onConfirmed={(confirmationId) =>
            void confirmLanguageChange(
              pendingLanguage.language,
              confirmationId,
              pendingLanguage.generation
            )
          }
          onCancel={() => {
            if (
              languageGeneration.current !== pendingLanguage.generation ||
              languageInFlight.current
            ) {
              return
            }
            languageGeneration.current += 1
            setPendingLanguage(null)
          }}
        />
      )}
      {reloadRequiredMessage !== null && (
        <FormDialog
          title={m.settings_language_reload_title()}
          warnOnDirty={false}
          onClose={reloadPage}
          onSubmit={reloadPage}
          footer={
            <Button type="submit" size="sm" autoFocus>
              {m.boundary_reload()}
            </Button>
          }
        >
          <p role="alert" className="text-sm" data-testid="company-language-reload-required">
            {reloadRequiredMessage}
          </p>
        </FormDialog>
      )}
    </SettingsSection>
  )
}
