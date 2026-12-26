import { useStore } from '@/store/useStore'
import { masqueradeModel } from '@/auth/masqueradeModelInstance'
import { writeStoredLastCompanyId } from '@/lib/displayPrefs'
import { m } from '@/i18n'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'

interface CompanySwitcherProps {
  onSwitch?: () => void
}

/**
 * Sidebar header switcher shown when the signed-in person holds more than one active company
 * membership outside View as member mode. Persists the selected company id in device storage.
 */
export function CompanySwitcher({ onSwitch }: CompanySwitcherProps) {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const companySummaries = useStore((state) => state.companySummaries)
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const available = companySummaries.filter((company) => company.roleStatus !== 'unavailable')

  if (masqueradeActive || available.length <= 1) return null

  const activeCompany = available.find((company) => company.id === activeCompanyId)

  const items = available.map(({ id, name }) => ({ value: id, label: name }))

  const handleChange = (nextCompanyId: string | null) => {
    if (!nextCompanyId || nextCompanyId === activeCompanyId) return
    // Switching would drop queued edits, so the current company stays until they are saved.
    const { planning, setNotice } = useStore.getState()
    if (planning.phase.kind === 'writing') {
      setNotice(m.nav_switch_company_writing(), 'error')
      return
    }
    writeStoredLastCompanyId(nextCompanyId)
    void masqueradeModel.transitionCompany(nextCompanyId)
    onSwitch?.()
  }

  return (
    <div className="w-full min-w-0 group-data-[collapsible=icon]:hidden">
      <Select items={items} value={activeCompanyId ?? ''} onValueChange={handleChange}>
        <SelectTrigger
          size="sm"
          data-testid="company-switcher"
          aria-label={m.nav_switch_company()}
          className="w-full min-w-0"
        >
          <SelectValue className="truncate">{activeCompany?.name ?? ''}</SelectValue>
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          {available.map((company) => (
            <SelectItem key={company.id} value={company.id}>
              {company.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
