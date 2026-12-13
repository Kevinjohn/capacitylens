import { ArrowRightIcon, BookOpenIcon, LifeBuoyIcon, PlayIcon } from 'lucide-react'
import { Link, useOutletContext } from 'react-router'
import { useTourOperation } from '@/hooks/useTourOperation'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { Button } from './ui/button'
import { ListPage } from './common/ListPage'
import { useDiagnosticsAccessDecision } from './diagnostics/useDiagnosticsAccessDecision'
import { APP_NAME } from '@capacitylens/shared/brand'
import { ROUTE_DIAGNOSTICS } from '@/lib/tourAnchors'

/** Context the app shell passes to routed pages through its `Outlet`. */
export type AppOutletContext = { showOrientation: (trigger: HTMLButtonElement) => void }

/** Shared guidance and a role-aware route to the existing schedule tour. */
export function HelpView() {
  const setNotice = useStore((state) => state.setNotice)
  const shell = useOutletContext<AppOutletContext | null>()
  const diagnosticsAllowed = useDiagnosticsAccessDecision() === 'allowed'
  const { canShowTour, tourBusy, showTour } = useTourOperation(setNotice)

  return (
    <ListPage title={m.help_title()}>
      <div className="divide-y border-y">
        <div className="space-y-3 py-5">
          <p className="text-sm text-muted-foreground">{m.help_description()}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              data-testid="show-tour"
              disabled={!canShowTour || tourBusy}
              aria-busy={tourBusy || undefined}
              onClick={() => void showTour()}
            >
              <PlayIcon aria-hidden="true" />
              {m.help_show_tour()}
            </Button>
            <Button
              size="sm"
              variant="outline"
              data-testid="product-orientation-reopen"
              onClick={(event) => shell?.showOrientation(event.currentTarget)}
            >
              {m.product_orientation_heading({ app: APP_NAME })}
            </Button>
          </div>
        </div>
        <a
          className="flex items-center gap-3 py-5 text-sm font-medium text-ink hover:text-brand"
          href="https://kevinjohn.github.io/capacitylens/using/"
        >
          <BookOpenIcon aria-hidden="true" className="size-5" />
          {m.help_user_guides()}
          <ArrowRightIcon className="ml-auto size-4" aria-hidden="true" />
        </a>
        {diagnosticsAllowed && (
          <div className="relative flex items-center gap-3 py-5 text-sm text-ink hover:text-brand">
            <LifeBuoyIcon className="size-5 shrink-0" aria-hidden="true" />
            <span>
              <Link
                to={ROUTE_DIAGNOSTICS}
                className="font-medium after:absolute after:inset-0"
                aria-describedby="diagnostics-summary"
              >
                {m.nav_diagnostics()}
              </Link>
              <span id="diagnostics-summary" className="block text-muted-foreground">
                {m.help_diagnostics_description()}
              </span>
            </span>
            <ArrowRightIcon className="ml-auto size-4 shrink-0" aria-hidden="true" />
          </div>
        )}
      </div>
    </ListPage>
  )
}
