import { SignOutButton } from './SignOutButton'
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  const [name, setName] = useState('')
  const [language, setLanguage] = useState<Locale>(() => resolveSupportedLanguage(defaultLanguage))
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(1)
  const [timeZone, setTimeZone] = useState(DEFAULT_TIME_ZONE)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (defaultLanguage !== undefined) syncLocale(defaultLanguage)
  }, [defaultLanguage])

  const submit = async () => {
    if (busy) return
    const canonicalName = parseUserName(name)
    if (canonicalName === null) {
      setError(resolveNameFailureMessage(name))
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
        throw new Error(result.failure.message ?? m.company_setup_failed())
      }
      await onCreated()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : m.company_setup_failed())
    } finally {
      setBusy(false)
    }
  }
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
          <select
            id={`${id}-language`}
            value={language}
            onChange={(event) => {
              const next = resolveSupportedLanguage(event.target.value)
              syncLocale(next)
              setLanguage(next)
            }}
            disabled={busy}
            className="h-9 w-full rounded-md border bg-surface px-3 text-sm"
          >
            {listSupportedLanguages().map((locale) => (
              <option key={locale} value={locale}>
                {resolveLanguageOptionLabel(locale)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-week`}>{m.settings_week_start_label()}</Label>
          <select
            id={`${id}-week`}
            aria-describedby={`${id}-calendar`}
            value={weekStartsOn}
            onChange={(event) => setWeekStartsOn(event.target.value === '0' ? 0 : 1)}
            disabled={busy}
            className="h-9 w-full rounded-md border bg-surface px-3 text-sm"
          >
            <option value="1">{m.settings_week_start_monday()}</option>
            <option value="0">{m.settings_week_start_sunday()}</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-zone`}>{m.settings_timezone_label()}</Label>
          <select
            id={`${id}-zone`}
            aria-describedby={`${id}-calendar`}
            value={timeZone}
            onChange={(event) => setTimeZone(event.target.value)}
            disabled={busy}
            className="h-9 w-full rounded-md border bg-surface px-3 text-sm"
          >
            {listSupportedTimeZones().map((zone) => (
              <option key={zone} value={zone}>
                {resolveTimeZoneOptionLabel(zone)}
              </option>
            ))}
          </select>
        </div>
        <p id={`${id}-calendar`} className="text-sm leading-relaxed text-muted-foreground">
          {m.company_setup_calendar_hint()}
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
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
