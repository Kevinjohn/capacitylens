import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, scopedQueryOptions } from '@/api/queryClient'
import { useQueryScope } from '@/api/useQueryScope'
import { Link, useLocation } from 'react-router'
import { Check, PlayIcon } from 'lucide-react'
import { useCan, useRole } from '@/auth/permissionContext'
import { useTourOperation } from '@/hooks/useTourOperation'
import { gettingStartedApi } from '@/account/gettingStartedApi'
import type { GettingStartedSteps } from '@/account/gettingStartedApi'
import { useStore } from '@/store/useStore'
import { Button } from './ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog'
import { m } from '@/i18n'
import { resolveMasqueradeContextRefusal } from '@/lib/errorMessage'

function StepRow({ done, label, to }: { done: boolean; label: string; to: string }) {
  const labelContent = done ? (
    <span className="text-muted-foreground line-through">
      <span className="sr-only">{m.gs_step_done_sr()}</span>
      {label}
    </span>
  ) : (
    <Link to={to} className="font-medium text-brand underline-offset-2 hover:underline">
      {label}
    </Link>
  )
  return (
    <li className="flex items-center gap-2 text-sm">
      {done ? (
        <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />
      ) : (
        <span
          aria-hidden="true"
          className="size-4 shrink-0 rounded-full border-[1.5px] border-muted-foreground/50"
        />
      )}
      <div className="min-w-0">{labelContent}</div>
    </li>
  )
}

/** Shows company setup guidance based on the active company state. */
export function GettingStarted() {
  const companyId = useStore((state) => state.activeCompanyId)
  const masqueradeKind = useStore((state) => state.masquerade.kind)
  const canWrite = useCan('planning:write')
  // Company getting started is outside the read-only member projection, including its transitions.
  if (!companyId || masqueradeKind !== 'inactive') return null
  // Readers never see the panel, so they must not read its state or receive its load notice.
  if (!canWrite) return null
  return <GettingStartedForCompany key={companyId} companyId={companyId} />
}

function isChecklistOpenByDefault(pathname: string): boolean {
  return pathname === '/'
}

function GettingStartedForCompany({ companyId }: { companyId: string }) {
  const setNotice = useStore((state) => state.setNotice)
  const role = useRole()
  const { pathname } = useLocation()
  const [openChoice, setOpenChoice] = useState<{ path: string; open: boolean } | null>(null)
  const open = openChoice?.path === pathname ? openChoice.open : isChecklistOpenByDefault(pathname)
  const setOpen = (value: boolean) => setOpenChoice({ path: pathname, open: value })
  const { canShowTour, tourBusy, showTour } = useTourOperation(setNotice)
  const {
    dismissed,
    steps,
    loaded,
    loadFailed,
    retryLoad,
    confirmOpen,
    setConfirmOpen,
    saving,
    dismiss,
  } = useCompanyDismissal(companyId, setNotice)
  const done = Object.values(steps).filter(Boolean).length
  const requestDismiss = () => setConfirmOpen(true)
  if (done === 5 || !loaded || dismissed) return null
  const canDismiss = isOwnerOrAdmin(role)

  return (
    <div
      className="relative border-b border-line bg-surface"
      data-testid="getting-started-progress"
    >
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm sm:px-6">
        <span className="font-semibold text-ink">{m.gs_title()}</span>
        <span className="font-medium tabular-nums text-muted-foreground">{done}/5</span>
        <div
          role="progressbar"
          aria-label={m.gs_title()}
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={done}
          className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-line sm:max-w-48"
        >
          <div
            className="h-full rounded-full bg-brand transition-[width]"
            style={{ width: `${done * 20}%` }}
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {loadFailed && (
            <Button size="sm" variant="outline" onClick={retryLoad}>
              {m.gs_retry()}
            </Button>
          )}
          <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? m.gs_hide_card() : m.gs_show_card()}
          </Button>
          {canDismiss && (
            <Button
              size="sm"
              variant="ghost"
              onClick={requestDismiss}
              data-testid="getting-started-dismiss"
            >
              {m.gs_dismiss()}
            </Button>
          )}
        </div>
      </div>
      {open && (
        <GettingStartedChecklist
          steps={steps}
          canShowTour={canShowTour}
          tourBusy={tourBusy}
          showTour={showTour}
        />
      )}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{m.gs_confirm_dismiss()}</AlertDialogTitle>
            <AlertDialogDescription>{m.gs_confirm_dismiss_detail()}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>{m.gs_no()}</AlertDialogCancel>
            <Button disabled={saving} onClick={() => void dismiss()}>
              {m.gs_yes()}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function GettingStartedChecklist({
  steps,
  canShowTour,
  tourBusy,
  showTour,
}: {
  steps: GettingStartedSteps
  canShowTour: boolean
  tourBusy: boolean
  showTour: () => Promise<void>
}) {
  return (
    <section
      aria-label={m.gs_title()}
      data-testid="getting-started"
      className="flex flex-col gap-3 px-4 pt-3 pb-4 sm:px-6"
    >
      <div className="grid w-full gap-5 sm:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">{m.gs_first_booking()}</h3>
          <ol className="space-y-2">
            <StepRow done={steps.person} label={m.gs_step_person()} to="/resources" />
            <StepRow done={steps.activity} label={m.gs_step_activity()} to="/activities" />
            <StepRow done={steps.scheduled} label={m.gs_step_schedule()} to="/" />
          </ol>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">{m.gs_client_work()}</h3>
          <ol className="space-y-2">
            <StepRow done={steps.client} label={m.gs_add_client()} to="/clients" />
            <StepRow done={steps.project} label={m.gs_add_project_to_client()} to="/projects" />
          </ol>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-sm text-muted-foreground">{m.gs_subtitle()}</p>
        <Button
          className="shrink-0"
          onClick={() => void showTour()}
          data-testid="getting-started-tour"
          size="sm"
          variant="outline"
          disabled={!canShowTour || tourBusy}
          aria-busy={tourBusy || undefined}
        >
          <PlayIcon aria-hidden="true" />
          {m.gs_show_me_around()}
        </Button>
      </div>
    </section>
  )
}

/** Shown until the server first reports the company's milestones. */
const NO_STEPS: GettingStartedSteps = {
  person: false,
  client: false,
  project: false,
  activity: false,
  scheduled: false,
}

function useCompanyDismissal(
  companyId: string,
  setNotice: (message: string, tone: 'error') => void
) {
  // Once dismissed, here or by the server, the company is never read again in this mount.
  const [dismissedHere, setDismissedHere] = useState(false)
  // Every committed or refetched planning change advances the revision and carries fresh milestones.
  const planningRevision = useStore((state) => state.planning.revision)
  const planningGettingStarted = useStore((state) =>
    state.planning.context?.companyId === companyId ? (state.planning.gettingStarted ?? null) : null
  )
  const hasPlanningSummary = planningGettingStarted !== null
  const scope = useQueryScope()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const query = useQuery({
    ...scopedQueryOptions(
      api.api.gettingStarted.show.queryOptions(
        { params: { companyId } },
        {
          enabled: !dismissedHere && !hasPlanningSummary,
          // A revision change keeps the current milestones on screen until the new read lands.
          placeholderData: keepPreviousData,
          retry: false,
          refetchOnWindowFocus: false,
        }
      ),
      scope,
      [planningRevision]
    ),
    queryFn: ({ signal }) => gettingStartedApi.read(companyId, signal).then((data) => ({ data })),
  })
  const { refetch, error, errorUpdatedAt } = query
  useEffect(() => {
    if (!error || dismissedHere || hasPlanningSummary) return
    console.error('GettingStarted: company state could not be loaded')
    setNotice(m.gs_load_failed(), 'error')
  }, [error, errorUpdatedAt, dismissedHere, hasPlanningSummary, setNotice])
  const serverDismissed = hasPlanningSummary
    ? planningGettingStarted.dismissed
    : query.data?.data.dismissed === true
  // Adjusting state while rendering: the next render disables the query before any re-read.
  if (serverDismissed && !dismissedHere) setDismissedHere(true)
  const dismissed = dismissedHere || serverDismissed
  const steps = hasPlanningSummary
    ? planningGettingStarted.steps
    : (query.data?.data.steps ?? NO_STEPS)
  const loaded = hasPlanningSummary || query.data !== undefined || query.isError
  const loadFailed =
    !hasPlanningSummary && (query.isError || (query.isFetched && query.data === undefined))

  const dismiss = async () => {
    if (saving) return
    setSaving(true)
    try {
      await gettingStartedApi.dismiss(companyId)
      setDismissedHere(true)
      useStore.setState((state) =>
        state.planning.context?.companyId === companyId && state.planning.gettingStarted
          ? {
              planning: {
                ...state.planning,
                gettingStarted: { ...state.planning.gettingStarted, dismissed: true },
              },
            }
          : {}
      )
      setConfirmOpen(false)
    } catch (failure) {
      // A failed dismissal must remain visible so getting started is not presented as durably dismissed.
      console.error('GettingStarted: dismissal could not be saved')
      setNotice(resolveMasqueradeContextRefusal(failure) ?? m.gs_dismiss_failed(), 'error')
      setConfirmOpen(false)
    } finally {
      setSaving(false)
    }
  }
  return {
    dismissed,
    steps,
    loaded,
    loadFailed,
    retryLoad: () => void refetch(),
    confirmOpen,
    setConfirmOpen,
    saving,
    dismiss,
  }
}
