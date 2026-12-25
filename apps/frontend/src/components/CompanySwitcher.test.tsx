import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useStore } from '@/store/useStore'
import { masqueradeModel } from '@/auth/masqueradeModelInstance'
import { CompanySwitcher } from './CompanySwitcher'

describe('CompanySwitcher', () => {
  beforeEach(() => {
    localStorage.clear()
    useStore.setState({
      activeCompanyId: 'co-a',
      masquerade: { kind: 'inactive' },
      companySummaries: [
        { id: 'co-a', name: 'Alpha Studio', role: 'owner' },
        { id: 'co-b', name: 'Beta Agency', role: 'editor' },
      ],
      companySummariesComplete: true,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('stays hidden when the user holds only one active membership', () => {
    useStore.setState({
      companySummaries: [{ id: 'co-a', name: 'Alpha Studio', role: 'owner' }],
    })
    render(<CompanySwitcher />)
    expect(screen.queryByTestId('company-switcher')).not.toBeInTheDocument()
  })

  it('stays hidden during View as member mode', () => {
    useStore.setState({
      masquerade: {
        kind: 'active',
        state: {
          companyId: 'co-a',
          companyName: 'Alpha Studio',
          targetUserId: 'u-2',
          targetName: 'Viewer',
          effectiveRole: 'viewer',
          startedAt: '2026-01-01T00:00:00.000Z',
          expiresAt: '2026-01-01T00:15:00.000Z',
          token: 'tok',
          permissions: [],
          canSeePrivateNames: false,
          canSeeTimeOffNote: false,
        },
      },
    })
    render(<CompanySwitcher />)
    expect(screen.queryByTestId('company-switcher')).not.toBeInTheDocument()
  })

  it('switches companies and persists the selection in localStorage', async () => {
    const user = userEvent.setup({ delay: null })
    const transitionSpy = vi.spyOn(masqueradeModel, 'transitionCompany').mockResolvedValue(true)
    const onSwitch = vi.fn()

    render(<CompanySwitcher onSwitch={onSwitch} />)

    const trigger = screen.getByTestId('company-switcher')
    expect(trigger).toHaveTextContent('Alpha Studio')
    trigger.focus()
    await user.keyboard('{ArrowDown}')

    const betaOption = await screen.findByRole('option', { name: 'Beta Agency' })
    await user.click(betaOption)

    await waitFor(() => expect(transitionSpy).toHaveBeenCalledWith('co-b'))
    expect(localStorage.getItem('capacitylens/lastCompanyId')).toBe('co-b')
    expect(onSwitch).toHaveBeenCalledOnce()
  })
})
