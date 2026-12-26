import { SignOutButton } from './SignOutButton'
import { useEffect, useId, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { requestApi } from '@/api/queryClient'
import { parseUserName } from '@capacitylens/shared/lib/strings'
import {
  DEFAULT_TIME_ZONE,
  listSupportedTimeZones,
  resolveTimeZoneOptionLabel,
} from '@/lib/timezones'
import { resolveNameFailureMessage } from '@/lib/validation'
import {
  listSupportedLanguages,
  m,
  resolveLanguageOptionLabel,
  resolveSupportedLanguage,
  syncLocale,
  useLocale,
} from '@/i18n'
import type { Locale } from '@/i18n'
import { CompanySetupRecoveryError } from './companySetupError'
import type { CompanySetupRecoveryErrorCode } from './companySetupError'

type SetupError =
  | { kind: 'name'; value: string }
  | { kind: 'message'; text: string }
  | { kind: 'failed' }
  | { kind: 'recovery'; code: CompanySetupRecoveryErrorCode }

/** Collects the company name, language and fixed calendar convention after native identity authentication. */
export function CompanySetup({
  defaultLanguage,
  onCreated,
  onConflict,
  onSignOut,
}: {
  defaultLanguage?: Locale | undefined
  onCreated: () => Promise<void> | void
  onConflict: () => Promise<boolean>
  onSignOut: () => Promise<void> | void
}) {
  const id = useId()
  useLocale()
  const timeZones = useMemo(() => listSupportedTimeZones(), [])
  const [name, setName] = useState('')
  const resolvedDefault = resolveSupportedLanguage(defaultLanguage)
  const [selectedLanguage, setSelectedLanguage] = useState<Locale | null>(null)
  const language = selectedLanguage ?? resolvedDefault
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(1)
  const [timeZone, setTimeZone] = useState(DEFAULT_TIME_ZONE)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<SetupError | null>(null)

  useEffect(() => {
    if (selectedLanguage === null && defaultLanguage !== undefined) {
      syncLocale(resolvedDefault)
    }
  }, [defaultLanguage, resolvedDefault, selectedLanguage])

  const submit = async () => {
    if (busy) return
    const canonicalName = parseUserName(name)
    if (canonicalName === null) {
      setError({ kind: 'name', value: name })
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await requestApi('api.first_company_setup.store', {
        body: { name: canonicalName, weekStartsOn, timeZone, language },
      })
      if (!result.ok) {
        if (result.failure.status === 409 && (await onConflict())) return
        setError(
          result.failure.message
            ? { kind: 'message', text: result.failure.message }
            : { kind: 'failed' }
        )
        return
      }
      await onCreated()
    } catch (failure) {
      if (failure instanceof CompanySetupRecoveryError) {
        setError({ kind: 'recovery', code: failure.code })
      } else {
        setError(
          failure instanceof Error ? { kind: 'message', text: failure.message } : { kind: 'failed' }
        )
      }
    } finally {
      setBusy(false)
    }
  }

  const errorMessage =
    error === null
      ? null
      : error.kind === 'name'
        ? resolveNameFailureMessage(error.value)
        : error.kind === 'failed'
          ? m.company_setup_failed()
          : error.kind === 'recovery'
            ? error.code === 'conflict_verify_failed'
              ? m.company_setup_conflict_verify_failed()
              : m.company_setup_refresh_failed()
            : error.text

  return (
    <main className="flex min-h-screen items-center justify-center p-6" data-testid="company-setup">
      <form
        className="w-full max-w-md space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <h1 className="text-2xl font-semibold">{m.company_setup_title()}</h1>
        <p className="text-sm text-muted-foreground">{m.company_setup_intro()}</p>
        <div className="space-y-2">
          <Label htmlFor={id}>{m.company_setup_name_label()}</Label>
          <Input
            id={id}
            data-testid="company-setup-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            autoComplete="organization"
            disabled={busy}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-language`}>{m.company_setup_language_label()}</Label>
          <Select
            value={language}
            disabled={busy}
            onValueChange={(value) => {
              if (value === null) return
              const next = resolveSupportedLanguage(value)
              syncLocale(next)
              setSelectedLanguage(next)
            }}
          >
            <SelectTrigger id={`${id}-language`} className="w-full">
              <SelectValue>{resolveLanguageOptionLabel(language)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {listSupportedLanguages().map((locale) => (
                <SelectItem key={locale} value={locale}>
                  {resolveLanguageOptionLabel(locale)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-week`}>{m.settings_week_start_label()}</Label>
          <Select
            value={String(weekStartsOn)}
            disabled={busy}
            onValueChange={(value) => {
              if (value === null) return
              setWeekStartsOn(value === '0' ? 0 : 1)
            }}
          >
            <SelectTrigger id={`${id}-week`} aria-describedby={`${id}-calendar`} className="w-full">
              <SelectValue>
                {weekStartsOn === 0
                  ? m.settings_week_start_sunday()
                  : m.settings_week_start_monday()}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">{m.settings_week_start_monday()}</SelectItem>
              <SelectItem value="0">{m.settings_week_start_sunday()}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-zone`}>{m.settings_timezone_label()}</Label>
          <Select
            value={timeZone}
            disabled={busy}
            onValueChange={(value) => {
              if (value !== null) setTimeZone(value)
            }}
          >
            <SelectTrigger id={`${id}-zone`} aria-describedby={`${id}-calendar`} className="w-full">
              <SelectValue>{resolveTimeZoneOptionLabel(timeZone)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {timeZones.map((zone) => (
                <SelectItem key={zone} value={zone}>
                  {resolveTimeZoneOptionLabel(zone)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p id={`${id}-calendar`} className="text-sm leading-relaxed text-muted-foreground">
          {m.company_setup_calendar_hint()}
        </p>
        {errorMessage && (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        )}
        <Button
          data-testid="company-setup-submit"
          type="submit"
          disabled={busy || !name.trim()}
          className="w-full"
        >
          {busy ? m.company_setup_creating() : m.company_setup_create()}
        </Button>
        <SignOutButton variant="link" disabled={busy} onSignOut={onSignOut} className="w-full">
          {m.company_setup_sign_out()}
        </SignOutButton>
      </form>
    </main>
  )
}
