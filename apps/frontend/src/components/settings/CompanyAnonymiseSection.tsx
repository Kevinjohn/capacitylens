import { useEffect, useReducer, useRef } from 'react'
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

type AnonymiseState =
  | { kind: 'idle' }
  | { kind: 'confirming' }
  | { kind: 'proving'; generation: number }
  | { kind: 'submitting'; generation: number }
  | { kind: 'uncertainReloadRequired'; dialogOpen: boolean }
  | { kind: 'committedReloadRequired' }

type AnonymiseEvent =
  | { type: 'companyChanged' }
  | { type: 'opened' }
  | { type: 'dismissed' }
  | { type: 'proofRequested'; generation: number }
  | { type: 'proofCancelled'; generation: number }
  | { type: 'submitted'; generation: number }
  | { type: 'settled'; generation: number; outcome: 'committed' | 'uncertain' | 'unchanged' }

const idle: AnonymiseState = { kind: 'idle' }

function transitionAnonymise(state: AnonymiseState, event: AnonymiseEvent): AnonymiseState {
  switch (event.type) {
    case 'companyChanged':
      return state.kind === 'committedReloadRequired' || state.kind === 'uncertainReloadRequired'
        ? state
        : idle
    case 'opened':
      if (state.kind === 'uncertainReloadRequired') return { ...state, dialogOpen: true }
      return state.kind === 'idle' ? { kind: 'confirming' } : state
    case 'dismissed':
      if (state.kind === 'uncertainReloadRequired') return { ...state, dialogOpen: false }
      return state.kind === 'confirming' ? idle : state
    case 'proofRequested':
      return state.kind === 'confirming' ? { kind: 'proving', generation: event.generation } : state
    case 'proofCancelled':
    case 'submitted':
      if (state.kind !== 'proving' || state.generation !== event.generation) return state
      return event.type === 'submitted'
        ? { kind: 'submitting', generation: event.generation }
        : { kind: 'confirming' }
    case 'settled':
      if (state.kind !== 'submitting' || state.generation !== event.generation) return state
      if (event.outcome === 'committed') return { kind: 'committedReloadRequired' }
      if (event.outcome === 'uncertain') {
        return { kind: 'uncertainReloadRequired', dialogOpen: true }
      }
      return idle
  }
}

/** Confirms anonymising all people against the active native session. */
export function CompanyAnonymiseSection() {
  const companyId = useStore((state) => state.activeCompanyId)
  const setNotice = useStore((state) => state.setNotice)
  const allowed = useCan('company:anonymise')
  const [state, dispatch] = useReducer(transitionAnonymise, idle)
  const generation = useRef(0)
  const inFlight = useRef(false)
  // Either a confirmed or possible commit keeps planning writes suspended until reload.
  const reloadOnLeave = useRef(false)

  useEffect(() => {
    const unsubscribe = useStore.subscribe((current, previous) => {
      if (current.activeCompanyId === previous.activeCompanyId) return
      generation.current += 1
      if (!reloadOnLeave.current) inFlight.current = false
      dispatch({ type: 'companyChanged' })
    })
    return () => {
      unsubscribe()
      // A replacement still running reloads if it later reports a confirmed or possible commit.
      generation.current += 1
      if (reloadOnLeave.current) reloadPage()
    }
  }, [])

  if (!allowed || !companyId) return null

  const submit = async (confirmationId: string, submittedGeneration: number) => {
    const isCurrent = () =>
      generation.current === submittedGeneration &&
      useStore.getState().activeCompanyId === companyId
    if (inFlight.current || !isCurrent()) return

    inFlight.current = true
    dispatch({ type: 'submitted', generation: submittedGeneration })
    const outcome = await runSuspendedReplacement({
      send: () => companyDataRequests.anonymiseCompanyPeople(companyId, confirmationId),
      recovery: 'reload',
    })
    if (outcome.kind === 'committed' || outcome.kind === 'uncertain') {
      if (!isCurrent()) {
        reloadPage()
        return
      }
      reloadOnLeave.current = true
      dispatch({ type: 'settled', generation: submittedGeneration, outcome: outcome.kind })
      if (outcome.kind === 'uncertain') {
        const { failure } = outcome
        const message =
          failure.kind === 'status'
            ? `HTTP ${failure.status} left the operation outcome uncertain.`
            : resolveErrorMessage(failure.cause)
        setNotice(message, 'error')
      }
      return
    }
    if (!isCurrent()) return

    inFlight.current = false
    generation.current += 1
    dispatch({ type: 'settled', generation: submittedGeneration, outcome: 'unchanged' })
    if (outcome.kind === 'blocked') setNotice(m.data_import_blocked_unsynced(), 'error')
    if (outcome.kind === 'refused') {
      setNotice(
        outcome.message ?? m.settings_archived_err_action({ status: outcome.status }),
        'error'
      )
    }
  }

  const uncertain = state.kind === 'uncertainReloadRequired'
  const dismiss = () => dispatch({ type: 'dismissed' })

  return (
    <SettingsSection
      title={m.settings_company_anonymise_heading()}
      help={m.settings_company_anonymise_help()}
      description={m.settings_company_anonymise_scope()}
      testId="settings-company-anonymise"
      danger
    >
      <Button
        type="button"
        variant="danger-soft"
        size="sm"
        className="w-fit self-start"
        onClick={() => dispatch({ type: 'opened' })}
      >
        {m.settings_company_anonymise_button()}
      </Button>
      {(state.kind === 'confirming' || (uncertain && state.dialogOpen)) && (
        <FormDialog
          title={m.settings_company_anonymise_confirm_title()}
          warnOnDirty={false}
          onClose={dismiss}
          footer={
            <>
              <Button type="button" size="sm" variant="outline" onClick={dismiss}>
                {m.form_cancel()}
              </Button>
              {uncertain ? (
                <Button type="button" size="sm" onClick={reloadPage}>
                  {m.boundary_reload()}
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    dispatch({ type: 'proofRequested', generation: generation.current })
                  }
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
      {state.kind === 'proving' && (
        <PasswordConfirmationDialog
          key={state.generation}
          action="anonymise"
          companyId={companyId}
          intent={{}}
          onConfirmed={(confirmationId) => void submit(confirmationId, state.generation)}
          onCancel={() => {
            if (generation.current !== state.generation || inFlight.current) return
            generation.current += 1
            dispatch({ type: 'proofCancelled', generation: state.generation })
          }}
        />
      )}
      {state.kind === 'submitting' && (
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
      {state.kind === 'committedReloadRequired' && (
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
