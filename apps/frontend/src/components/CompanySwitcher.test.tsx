import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useStore } from '@/store/useStore'
import { masqueradeModel } from '@/auth/masqueradeModelInstance'
import type { PlanningPhase } from '@/data/planning/planningCacheTypes'
import { CompanySwitcher } from './CompanySwitcher'

const writing: PlanningPhase = {
  kind: 'writing',
  write: {
    kind: 'new',
    execution: {
      mutationId: 'm1',
      baseRevision: 4,
      intent: { operation: 'allocation.delete', id: 'a1' },
    },
  },
  readError: null,
}

describe('CompanySwitcher', () => {
  beforeEach(() => {
    localStorage.clear()
    useStore.setState((state) => ({
      planning: { ...state.planning, phase: { kind: 'ready', lastWrite: null } },
      notice: null,
      activeCompanyId: 'co-a',
      masquerade: { kind: 'inactive' },
      companySummaries: [
        { id: 'co-a', name: 'Alpha Studio', role: 'owner' },
        { id: 'co-b', name: 'Beta Agency', role: 'editor' },
      ],
      companySummariesComplete: true,
    }))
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

  it('refuses to switch while a schedule change is still being saved', async () => {
    const user = userEvent.setup({ delay: null })
    const transitionSpy = vi.spyOn(masqueradeModel, 'transitionCompany').mockResolvedValue(true)
    const onSwitch = vi.fn()
    localStorage.setItem('capacitylens/lastCompanyId', 'co-a')

    render(<CompanySwitcher onSwitch={onSwitch} />)
    screen.getByTestId('company-switcher').focus()
    await user.keyboard('{ArrowDown}')
    const betaOption = await screen.findByRole('option', { name: 'Beta Agency' })
    // The change starts after the list opened, so the switcher must read the state when it is used.
    act(() => useStore.setState((state) => ({ planning: { ...state.planning, phase: writing } })))
    await user.click(betaOption)

    await waitFor(() =>
      expect(useStore.getState().notice).toMatchObject({
        message: 'Wait for pending schedule changes to finish before switching company.',
        tone: 'error',
      })
    )
    expect(transitionSpy).not.toHaveBeenCalled()
    expect(onSwitch).not.toHaveBeenCalled()
    expect(localStorage.getItem('capacitylens/lastCompanyId')).toBe('co-a')
    expect(screen.getByTestId('company-switcher')).toHaveTextContent('Alpha Studio')
  })
})
