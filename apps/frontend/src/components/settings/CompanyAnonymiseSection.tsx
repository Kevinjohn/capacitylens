import { useEffect, useRef, useState } from 'react'
import { m } from '@/i18n'
import { PasswordConfirmationDialog } from '@/auth/PasswordConfirmationDialog'
import { useCan } from '@/auth/permissionContext'
import { companyDataRequests } from '@/data/companyDataRequests'
import { runSuspendedReplacement } from '@/store/suspendedReplacement'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { reloadPage } from '@/lib/reloadPage'
import { useStore } from '@/store/useStore'
import { FormDialog } from '@/components/common/ui'
import { Button } from '@/components/ui/button'
import { SettingsSection } from './SettingsSection'

type Phase = 'idle' | 'confirming' | 'proving' | 'submitting' | 'committed'

/** Confirms anonymising all people against the active native session. */
export function CompanyAnonymiseSection() {
  const companyId = useStore((state) => state.activeCompanyId)
  const setNotice = useStore((state) => state.setNotice)
  const allowed = useCan('company:anonymise')
  const [phase, setPhase] = useState<Phase>('idle')
  // An uncertain outcome may have committed, so only a fresh load is safe from then on.
  const [requiresReload, setRequiresReload] = useState(false)
  const generation = useRef(0)
  const inFlight = useRef(false)
  // A commit keeps planning writes suspended until a reload, so leaving the page must reload too.
  const reloadOnLeave = useRef(false)

  useEffect(() => {
    let previous = useStore.getState().activeCompanyId
    const unsubscribe = useStore.subscribe((state) => {
      if (state.activeCompanyId === previous) return
      const leavingCompany = previous !== null
      previous = state.activeCompanyId
      generation.current += 1
      if (leavingCompany) {
        setPhase('idle')
        setRequiresReload(false)
      }
    })
    return () => {
      unsubscribe()
      // A request still running settles as no longer current, which reloads on commit.
      generation.current += 1
      if (reloadOnLeave.current) reloadPage()
    }
  }, [])

  if (!allowed || !companyId) return null

  const submit = async (confirmationId: string) => {
    if (inFlight.current || requiresReload || useStore.getState().activeCompanyId !== companyId) {
      return
    }
    inFlight.current = true
    const submittedGeneration = generation.current
    const isCurrent = () =>
      generation.current === submittedGeneration &&
      useStore.getState().activeCompanyId === companyId
    setPhase('submitting')
    const outcome = await runSuspendedReplacement({
      send: () => companyDataRequests.anonymiseCompanyPeople(companyId, confirmationId),
      recovery: 'reload',
    })
    if (outcome.kind === 'committed') {
      setRequiresReload(true)
      // Say what happened before reloading; a different company in view reloads at once.
      if (isCurrent()) {
        reloadOnLeave.current = true
        setPhase('committed')
      } else reloadPage()
      return
    }
    if (outcome.kind === 'uncertain') {
      // A lost or failed response after dispatch may follow a commit; only a fresh load is safe.
      const { failure } = outcome
      const message =
        failure.kind === 'status'
          ? `HTTP ${failure.status} left the operation outcome uncertain.`
          : resolveErrorMessage(failure.cause)
      if (isCurrent()) {
        setRequiresReload(true)
        setPhase('confirming')
        setNotice(message, 'error')
      } else reloadPage()
      return
    }
    if (isCurrent()) {
      if (outcome.kind === 'blocked') setNotice(m.data_import_blocked_unsynced(), 'error')
      if (outcome.kind === 'refused') {
        setNotice(
          outcome.message ?? m.settings_archived_err_action({ status: outcome.status }),
          'error'
        )
      }
    }
    inFlight.current = false
    if (isCurrent()) setPhase('idle')
  }

  return (
    <SettingsSection
      title={m.settings_company_anonymise_heading()}
      help={m.settings_company_anonymise_help()}
      testId="settings-company-anonymise"
      danger
    >
      <Button type="button" variant="danger-soft" size="sm" onClick={() => setPhase('confirming')}>
        {m.settings_company_anonymise_button()}
      </Button>
      {phase === 'confirming' && (
        <FormDialog
          title={m.settings_company_anonymise_confirm_title()}
          warnOnDirty={false}
          onClose={() => setPhase('idle')}
          footer={
            <>
              <Button type="button" size="sm" variant="outline" onClick={() => setPhase('idle')}>
                {m.form_cancel()}
              </Button>
              {requiresReload ? (
                <Button type="button" size="sm" onClick={reloadPage}>
                  {m.boundary_reload()}
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => setPhase('proving')}
                >
                  {m.settings_company_anonymise_button()}
                </Button>
              )}
            </>
          }
        >
          <p className="text-sm" data-testid="company-anonymise-consequences">
            {m.settings_company_anonymise_confirm_body()}
          </p>
        </FormDialog>
      )}
      {phase === 'proving' && (
        <PasswordConfirmationDialog
          action="anonymise"
          companyId={companyId}
          intent={{}}
          onConfirmed={(confirmationId) => void submit(confirmationId)}
          onCancel={() => setPhase('confirming')}
        />
      )}
      {phase === 'submitting' && (
        // Nothing may dismiss this while the request and its reload decision are pending.
        <FormDialog
          title={m.settings_company_anonymise_confirm_title()}
          warnOnDirty={false}
          onClose={() => {}}
        >
          <p role="status" className="text-sm" data-testid="company-anonymise-working">
            {m.settings_company_anonymise_working()}
          </p>
        </FormDialog>
      )}
      {phase === 'committed' && (
        <FormDialog
          title={m.settings_company_anonymise_done_title()}
          warnOnDirty={false}
          onClose={reloadPage}
          onSubmit={reloadPage}
          footer={
            <Button type="submit" size="sm" autoFocus>
              {m.boundary_reload()}
            </Button>
          }
        >
          <p role="status" className="text-sm text-ok" data-testid="company-anonymise-done">
            {m.settings_company_anonymise_done()}
          </p>
        </FormDialog>
      )}
    </SettingsSection>
  )
}
