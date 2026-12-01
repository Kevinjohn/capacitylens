import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { PermissionContext } from '@/auth/permissionContext'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany } from '@/test/fixtures'
import { permissionValue } from '@/test/permissionGrants'
import { reloadPage } from '@/lib/reloadPage'
import type { SuspendedReplacementOutcome } from '@/store/suspendedReplacement'
import { CompanyAnonymiseSection } from './CompanyAnonymiseSection'

const replacement = vi.hoisted(() => ({
  settle: null as null | ((outcome: SuspendedReplacementOutcome<unknown>) => void),
}))

vi.mock('@/lib/reloadPage', () => ({ reloadPage: vi.fn() }))
vi.mock('@/store/suspendedReplacement', () => ({
  runSuspendedReplacement: () =>
    new Promise((resolve) => {
      replacement.settle = resolve
    }),
}))
// The password step has its own tests; here it only has to confirm or cancel.
vi.mock('@/auth/PasswordConfirmationDialog', () => ({
  PasswordConfirmationDialog: ({
    onConfirmed,
    onCancel,
  }: {
    onConfirmed: (confirmationId: string) => void
    onCancel: () => void
  }) => (
    <div role="dialog" aria-label="Confirm it's you">
      <button type="button" onClick={() => onConfirmed('proof-1')}>
        Continue
      </button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  ),
}))

const title = 'Anonymise all people?'
const committed: SuspendedReplacementOutcome<unknown> = {
  kind: 'committed',
  data: undefined,
  headers: new Headers(),
  reloadRequired: false,
}

function renderSection() {
  return render(
    <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
      <CompanyAnonymiseSection />
    </PermissionContext.Provider>
  )
}

function openConfirmation() {
  fireEvent.click(screen.getByRole('button', { name: 'Anonymise all people' }))
  return screen.getByRole('dialog', { name: title })
}

async function confirmPassword() {
  fireEvent.click(within(openConfirmation()).getByRole('button', { name: 'Anonymise all people' }))
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  await act(async () => {})
}

async function settle(outcome: SuspendedReplacementOutcome<unknown>) {
  await act(async () => replacement.settle?.(outcome))
}

beforeEach(async () => {
  replacement.settle = null
  vi.mocked(reloadPage).mockClear()
  await resetStoreWithCompany('a-studio')
})

afterEach(() => useStore.getState().setNotice(null))

describe('CompanyAnonymiseSection', () => {
  it('states the consequences and offers Cancel and the action in the footer', () => {
    renderSection()
    const dialog = openConfirmation()
    expect(within(dialog).getByTestId('company-anonymise-consequences')).toHaveTextContent(
      'This cannot be undone.'
    )
    const footer = dialog.querySelector('[data-slot="dialog-footer"]')
    expect(footer).not.toBeNull()
    expect(within(footer as HTMLElement).getAllByRole('button')).toHaveLength(2)
    expect(within(footer as HTMLElement).getAllByRole('button')[0]).toHaveTextContent('Cancel')
    expect(within(footer as HTMLElement).getAllByRole('button')[1]).toHaveTextContent(
      'Anonymise all people'
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: title, hidden: true })).toBeNull()
  })

  it('shows only the password step, and its Cancel returns to the confirmation', () => {
    renderSection()
    fireEvent.click(
      within(openConfirmation()).getByRole('button', { name: 'Anonymise all people' })
    )
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1)
    expect(screen.getByRole('dialog', { name: "Confirm it's you" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument()
  })

  it('shows a working state that cannot be dismissed, then confirms before reloading', async () => {
    renderSection()
    await confirmPassword()
    const working = screen.getByRole('dialog', { name: title })
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1)
    expect(within(working).getByRole('status')).toHaveTextContent('Anonymising people…')
    expect(within(working).queryByRole('button')).toBeNull()
    fireEvent.keyDown(working, { key: 'Escape' })
    expect(screen.getByTestId('company-anonymise-working')).toBeInTheDocument()

    await settle(committed)
    const done = screen.getByRole('dialog', { name: 'People anonymised' })
    expect(within(done).getByRole('status')).toHaveTextContent(
      'All people in this company have been anonymised. Reload to view the updated schedule.'
    )
    expect(reloadPage).not.toHaveBeenCalled()
    fireEvent.click(within(done).getByRole('button', { name: 'Reload' }))
    expect(reloadPage).toHaveBeenCalledOnce()
  })

  it('reloads when the completed dialog is dismissed', async () => {
    renderSection()
    await confirmPassword()
    await settle(committed)
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'People anonymised' }), {
      key: 'Escape',
    })
    expect(reloadPage).toHaveBeenCalledOnce()
  })

  it('keeps an uncertain outcome on the confirmation with Reload instead of the action', async () => {
    renderSection()
    await confirmPassword()
    await settle({
      kind: 'uncertain',
      failure: { kind: 'status', status: 502, message: undefined },
      reloadRequired: true,
    })
    const dialog = screen.getByRole('dialog', { name: title })
    expect(within(dialog).getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(
      within(dialog).queryByRole('button', { name: 'Anonymise all people' })
    ).not.toBeInTheDocument()
    expect(useStore.getState().notice).toMatchObject({
      tone: 'error',
      message: 'HTTP 502 left the operation outcome uncertain.',
    })
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('reloads on departure after dismissing the uncertain outcome', async () => {
    const { unmount } = renderSection()
    await confirmPassword()
    await settle({
      kind: 'uncertain',
      failure: { kind: 'status', status: 502, message: undefined },
      reloadRequired: true,
    })
    fireEvent.click(
      within(screen.getByRole('dialog', { name: title })).getByRole('button', {
        name: 'Cancel',
      })
    )
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
    expect(reloadPage).not.toHaveBeenCalled()

    unmount()
    expect(reloadPage).toHaveBeenCalledOnce()
  })

  it('starts a new submission after a company switch while the previous one is pending', async () => {
    renderSection()
    await confirmPassword()
    const settlePrevious = replacement.settle
    if (!settlePrevious) throw new Error('The previous submission did not start.')

    act(() => {
      const store = useStore.getState()
      store.setCompanySummaries({
        list: [
          ...store.companySummaries,
          { id: 'a-loft', name: 'Stark Industries', role: 'owner' },
        ],
      })
      store.setActiveCompany('a-loft')
    })
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
    await confirmPassword()
    expect(screen.getByTestId('company-anonymise-working')).toBeInTheDocument()

    await act(async () => settlePrevious({ kind: 'refused', status: 403, message: 'Refused.' }))
    expect(screen.getByTestId('company-anonymise-working')).toBeInTheDocument()

    await settle(committed)
    expect(screen.getByTestId('company-anonymise-done')).toBeInTheDocument()
  })

  it('closes with the reason when the server refuses', async () => {
    renderSection()
    await confirmPassword()
    await settle({ kind: 'refused', status: 403, message: 'Only the Owner can do this.' })
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
    expect(useStore.getState().notice).toMatchObject({
      tone: 'error',
      message: 'Only the Owner can do this.',
    })
    expect(reloadPage).not.toHaveBeenCalled()
  })

  it('reloads when the page is left while the request runs and it then commits', async () => {
    const { unmount } = renderSection()
    await confirmPassword()
    unmount()
    expect(reloadPage).not.toHaveBeenCalled()
    await settle(committed)
    expect(reloadPage).toHaveBeenCalledOnce()
  })

  it('reloads when the page is left from the completed dialog', async () => {
    const { unmount } = renderSection()
    await confirmPassword()
    await settle(committed)
    expect(reloadPage).not.toHaveBeenCalled()
    unmount()
    expect(reloadPage).toHaveBeenCalledOnce()
  })

  it('keeps reload-required recovery across a company switch', async () => {
    const { unmount } = renderSection()
    await confirmPassword()
    await settle({
      kind: 'uncertain',
      failure: { kind: 'status', status: 502, message: undefined },
      reloadRequired: true,
    })

    act(() => {
      const store = useStore.getState()
      store.setCompanySummaries({
        list: [
          ...store.companySummaries,
          { id: 'a-loft', name: 'Stark Industries', role: 'owner' },
        ],
      })
      store.setActiveCompany('a-loft')
    })

    const dialog = screen.getByRole('dialog', { name: title })
    expect(within(dialog).getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(
      within(dialog).queryByRole('button', { name: 'Anonymise all people' })
    ).not.toBeInTheDocument()

    unmount()
    expect(reloadPage).toHaveBeenCalledOnce()
  })
})
