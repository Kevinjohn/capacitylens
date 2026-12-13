import { ChevronLeft, ChevronRight } from 'lucide-react'
import { m } from '@/i18n'
import { ZOOM_LEVELS } from '@/lib/schedulerConfig'
import type { WeeksZoom } from '@/lib/schedulerConfig'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const buildZoomLabel = (weeks: number) =>
  weeks > 1
    ? m.scheduler_weeks_option_other({ count: weeks })
    : m.scheduler_weeks_option_one({ count: weeks })

/** Zoom and date navigation callbacks for the schedule toolbar. */
export interface ToolbarDateNavigationProps {
  zoom: WeeksZoom
  onZoomChange: (zoom: WeeksZoom) => void
  onPanDays: (days: number) => void
  onToday: () => void
}

/** Lets users move the visible window, change zoom, or return to today. */
export function ToolbarDateNavigation({
  zoom,
  onZoomChange,
  onPanDays,
  onToday,
}: ToolbarDateNavigationProps) {
  return (
    <div
      data-testid="scheduler-date-controls"
      className="flex items-center rounded-md border border-line bg-surface p-0.5"
    >
      <div className="flex items-center gap-0.5">
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => onPanDays(-7)}
          aria-label={m.scheduler_nav_prev()}
          title={m.scheduler_nav_prev_title()}
        >
          <ChevronLeft />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="bg-brand-soft text-brand-soft-ink hover:bg-brand-soft/80"
          onClick={onToday}
        >
          {m.scheduler_nav_today()}
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          onClick={() => onPanDays(7)}
          aria-label={m.scheduler_nav_next()}
          title={m.scheduler_nav_next_title()}
        >
          <ChevronRight />
        </Button>
      </div>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
      {/* The accessible zoom name includes the visible span so speech input can target the words shown on screen. */}
      <Select
        items={ZOOM_LEVELS.map((weeks) => ({ value: String(weeks), label: buildZoomLabel(weeks) }))}
        value={String(zoom)}
        onValueChange={(value) => {
          if (value !== null) onZoomChange(Number(value) as WeeksZoom)
        }}
      >
        <SelectTrigger
          size="sm"
          aria-label={m.scheduler_weeks_visible_aria({ span: buildZoomLabel(zoom) })}
          className="w-auto"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {ZOOM_LEVELS.map((w) => (
              <SelectItem key={w} value={String(w)}>
                {buildZoomLabel(w)}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  )
}
