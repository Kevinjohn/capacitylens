import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import { useEffect, useRef, useState } from 'react'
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
import { ExampleDataConfirmation } from './settings/ExampleDataConfirmation'
import { useExampleData } from './settings/useExampleData'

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
  const exampleData = useExampleData()
  const previousScheduled = useRef<boolean | null>(null)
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
  const done = Number(steps.person) + Number(steps.activity) + Number(steps.scheduled)
  const requestDismiss = () => setConfirmOpen(true)
  useEffect(() => {
    if (!loaded || loadFailed) return
    if (previousScheduled.current === null) {
      previousScheduled.current = steps.scheduled
      return
    }
    if (
      !previousScheduled.current &&
      steps.scheduled &&
      !exampleData.suppressFirstBookingCompletion &&
      pathname === '/' &&
      useStore.getState().notice === null
    ) {
      setNotice(m.gs_first_booking_complete(), 'info')
    }
    previousScheduled.current = steps.scheduled
  }, [
    loaded,
    loadFailed,
    steps.scheduled,
    exampleData.suppressFirstBookingCompletion,
    pathname,
    setNotice,
  ])
  if (!loaded || dismissed) return null
  if (steps.scheduled) return null
  const canDismiss = isOwnerOrAdmin(role)

  return (
    <div
      className="relative border-b border-line bg-surface"
      data-testid="getting-started-progress"
    >
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm sm:px-6">
        <span className="font-semibold text-ink">{m.gs_title()}</span>
        {loadFailed ? (
          <span role="status" className="text-sm text-muted-foreground">
            {m.gs_progress_unavailable()}
          </span>
        ) : (
          <>
            <span className="font-medium tabular-nums text-muted-foreground">
              {m.gs_booking_progress({ done })}
            </span>
            <div
              role="progressbar"
              aria-label={m.gs_title()}
              aria-valuemin={0}
              aria-valuemax={3}
              aria-valuenow={done}
              className="h-1.5 min-w-16 flex-1 overflow-hidden rounded-full bg-line sm:max-w-48"
            >
              <div
                className="h-full rounded-full bg-brand transition-[width]"
                style={{ width: `${Math.min(done, 3) * (100 / 3)}%` }}
              />
            </div>
          </>
        )}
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
      {open && !loadFailed && (
        <GettingStartedChecklist
          steps={steps}
          canShowTour={canShowTour}
          tourBusy={tourBusy}
          showTour={showTour}
          canExplore={exampleData.eligible}
          onExplore={exampleData.requestAdd}
        />
      )}
      <ExampleDataConfirmation
        open={exampleData.confirmOpen}
        onOpenChange={exampleData.setConfirmOpen}
        busy={exampleData.busy}
        onConfirm={() => void exampleData.addExampleData()}
      />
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
  canExplore,
  onExplore,
}: {
  steps: GettingStartedSteps
  canShowTour: boolean
  tourBusy: boolean
  showTour: () => Promise<void>
  canExplore: boolean
  onExplore: () => void
}) {
  return (
    <section
      aria-label={m.gs_title()}
      data-testid="getting-started"
      className="flex max-h-[min(20rem,calc(100dvh-17rem))] flex-col gap-2 overflow-y-auto px-4 pt-2 pb-2 sm:px-6"
    >
      <div className="grid w-full gap-4 sm:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-semibold text-ink">{m.gs_first_booking()}</h3>
          <ol className="space-y-1">
            <StepRow done={steps.person} label={m.gs_step_person()} to="/resources" />
            <StepRow done={steps.activity} label={m.gs_step_activity()} to="/activities" />
            <StepRow done={steps.scheduled} label={m.gs_step_schedule()} to="/" />
          </ol>
          {canExplore && (
            <div className="mt-2">
              <Button size="sm" variant="outline" onClick={onExplore} className="whitespace-nowrap">
                {m.gs_explore_example_data()}
              </Button>
            </div>
          )}
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold text-ink">{m.gs_client_work()}</h3>
          <ol className="space-y-1">
            <StepRow done={steps.client} label={m.gs_add_client()} to="/clients" />
            <StepRow done={steps.project} label={m.gs_add_project_to_client()} to="/projects" />
          </ol>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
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
