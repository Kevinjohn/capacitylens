import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createDeferred } from '@/test/createDeferred'
import { resetStoreWithCompany, DEFAULT_COMPANY_ID } from '@/test/fixtures'
import { SettingsCompanyOptions } from './SettingsCompanySections'

// Compiling the whole message catalogue can outlast the default 5s timeout.
vi.setConfig({ testTimeout: 30_000 })

afterEach(() => vi.unstubAllGlobals())

beforeEach(async () => {
  await resetStoreWithCompany()
})

function renderOptions(
  canEdit: boolean,
  updateSetting = vi.fn().mockResolvedValue(undefined),
  canChangeLanguage = canEdit
) {
  render(options(canEdit, updateSetting, 'Wayne Enterprises', 'en', canChangeLanguage))
  return updateSetting
}

function options(
  canEdit: boolean,
  updateSetting: () => Promise<void>,
  companyName = 'Wayne Enterprises',
  language: 'en' = 'en',
  canChangeLanguage = canEdit
) {
  return (
    <SettingsCompanyOptions
      companyId={DEFAULT_COMPANY_ID}
      companyName={companyName}
      language={language}
      weekStartsOn={1}
      timezone="Europe/London"
      canEdit={canEdit}
      canChangeLanguage={canChangeLanguage}
      updateSetting={updateSetting}
    />
  )
}

async function chooseOption(trigger: HTMLElement, value: string) {
  const user = userEvent.setup({ delay: null })
  trigger.focus()
  await user.keyboard('{ArrowDown}')
  const option = await waitFor(() => {
    const match = document.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)
    if (!match) throw new Error(`Option with data-value="${value}" not found`)
    return match
  })
  await user.click(option)
}

describe('SettingsCompanyOptions', () => {
  it('lets editors save a company name through the settings update action', async () => {
    const user = userEvent.setup()
    const updateSetting = renderOptions(true)

    const name = screen.getByRole('textbox', { name: 'Company name' })
    await user.clear(name)
    await user.type(name, 'Wayne Group')
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(updateSetting).toHaveBeenCalledWith({ name: 'Wayne Group' })
  })

  it('saves the canonical name for decomposed accents and collapsed whitespace', async () => {
    const user = userEvent.setup()
    const updateSetting = renderOptions(true)

    await user.clear(screen.getByRole('textbox', { name: 'Company name' }))
    await user.type(screen.getByRole('textbox', { name: 'Company name' }), '  Jose\u0301   Wayne  ')
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(updateSetting).toHaveBeenCalledWith({ name: 'José Wayne' })
  })

  it('accepts setup-valid supplementary letters beyond the native input UTF-16 limit', async () => {
    const user = userEvent.setup()
    const updateSetting = renderOptions(true)
    const name = '𐐀'.repeat(51)
    const input = screen.getByRole('textbox', { name: 'Company name' })

    expect(input).not.toHaveAttribute('maxlength')

    await user.clear(input)
    await user.type(input, name)
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(updateSetting).toHaveBeenCalledWith({ name })
  })

  it('does not offer a save action for whitespace that canonicalizes to the current name', async () => {
    const user = userEvent.setup()
    renderOptions(true)

    await user.clear(screen.getByRole('textbox', { name: 'Company name' }))
    await user.type(screen.getByRole('textbox', { name: 'Company name' }), ' Wayne   Enterprises ')

    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument()
  })

  it('explains invalid changed names accessibly without sending an update', () => {
    const updateSetting = renderOptions(true)
    const input = screen.getByRole('textbox', { name: 'Company name' })

    fireEvent.change(input, { target: { value: 'Wayne\u0007' } })

    const error = screen.getByRole('alert')
    expect(error).toHaveTextContent('Remove emoji or special characters.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', error.id)
    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument()
    expect(updateSetting).not.toHaveBeenCalled()
  })

  it('shows the company name as read-only text for viewers', () => {
    renderOptions(false)

    expect(screen.queryByRole('textbox', { name: 'Company name' })).not.toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Wayne Enterprises' })).toBeInTheDocument()
  })

  it('does not offer a save action until the name changes', () => {
    renderOptions(true)

    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Company name' }), {
      target: { value: 'Wayne Group' },
    })
    expect(screen.getByRole('button', { name: 'Save name' })).toBeEnabled()
  })

  it('keeps keyboard focus on the field after Enter saves and the saved name arrives', async () => {
    const user = userEvent.setup()
    const updateSetting = vi.fn().mockResolvedValue(undefined)
    const { rerender } = render(options(true, updateSetting))
    const input = screen.getByRole('textbox', { name: 'Company name' })

    await user.clear(input)
    await user.type(input, 'Wayne Group{Enter}')
    rerender(options(true, updateSetting, 'Wayne Group'))

    expect(updateSetting).toHaveBeenCalledWith({ name: 'Wayne Group' })
    expect(screen.getByRole('textbox', { name: 'Company name' })).toHaveFocus()
    expect(screen.getByRole('textbox', { name: 'Company name' })).toHaveValue('Wayne Group')
  })

  it('returns focus to the field and keeps the draft when a clicked save fails', async () => {
    const user = userEvent.setup()
    renderOptions(true)
    const input = screen.getByRole('textbox', { name: 'Company name' })

    await user.clear(input)
    await user.type(input, 'Wayne Group')
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(input).toHaveFocus()
    expect(input).toHaveValue('Wayne Group')
    expect(screen.getByRole('button', { name: 'Save name' })).toBeEnabled()
  })

  it('replaces a stale draft when the stored name changes elsewhere, such as through Undo', () => {
    const updateSetting = vi.fn().mockResolvedValue(undefined)
    const { rerender } = render(options(true, updateSetting))
    const input = screen.getByRole('textbox', { name: 'Company name' })

    fireEvent.change(input, { target: { value: 'Wayne Group' } })
    rerender(options(true, updateSetting, 'Wayne Global'))

    expect(input).toHaveValue('Wayne Global')
    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument()
  })

  it('shows language as read-only text when the role cannot change company language', () => {
    renderOptions(true, vi.fn().mockResolvedValue(undefined), false)
    expect(screen.getByRole('textbox', { name: 'Company name' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Language' })).not.toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'English' })).toBeInTheDocument()
  })

  it('requires password confirmation when changing language, allows cancelling, and disables the trigger while saving', async () => {
    vi.resetModules()
    const { compilePseudoLocaleI18n } = await import('@/test/pseudoLocaleI18n')
    const compiled = await compilePseudoLocaleI18n()
    const pendingUpdate = createDeferred<{ ok: true; data: undefined; headers: Headers }>()
    const updateCompanyLanguage = vi.fn(() => pendingUpdate.promise)
    const fetchMock = vi.fn(async () =>
      Response.json({ data: { confirmationId: 'confirm-lang-1' } })
    )
    vi.stubGlobal('fetch', fetchMock)
    vi.doMock('@/i18n', () => compiled.i18n)
    vi.doMock('@/data/companyDataRequests', () => ({
      companyDataRequests: { updateCompanyLanguage },
    }))

    try {
      const { SettingsCompanyOptions: LocalizedOptions } = await import('./SettingsCompanySections')
      const { useStore: localizedStore } = await import('@/store/useStore')
      const { makeAppData, makeCompany } = await import('@/test/fixtures')
      const refreshPlanning = vi.fn().mockResolvedValue(true)
      localizedStore.setState({
        activeCompanyId: DEFAULT_COMPANY_ID,
        data: makeAppData({ companies: [makeCompany({ id: DEFAULT_COMPANY_ID, language: 'en' })] }),
        planning: {
          ...localizedStore.getState().planning,
          phase: { kind: 'ready', lastWrite: null },
          revision: 1,
          context: { identity: 'test', companyId: DEFAULT_COMPANY_ID },
        },
        planningReadyForReplacement: () => true,
        suspendPlanningIntents: () => () => {},
        refreshPlanning,
      })

      render(
        <LocalizedOptions
          companyId={DEFAULT_COMPANY_ID}
          companyName="Wayne Enterprises"
          language="en"
          weekStartsOn={1}
          timezone="Europe/London"
          canEdit
          canChangeLanguage
          updateSetting={vi.fn().mockResolvedValue(undefined)}
        />
      )

      const trigger = screen.getByRole('combobox', { name: 'Language' })
      expect(trigger).toHaveTextContent('English')
      expect(trigger).toBeEnabled()

      // Selecting another language opens the password confirmation pop-up without saving yet.
      await chooseOption(trigger, 'fr')
      const dialog = await screen.findByRole('dialog', { name: 'Confirm language change' })
      expect(dialog).toHaveTextContent(/Change the company language to .*everyone in the company/i)
      expect(updateCompanyLanguage).not.toHaveBeenCalled()

      // Cancelling leaves the language untouched and restores focus to the trigger.
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Confirm language change' })
        ).not.toBeInTheDocument()
      )
      expect(trigger).toHaveTextContent('English')
      expect(trigger).toHaveFocus()
      expect(updateCompanyLanguage).not.toHaveBeenCalled()

      // Selecting again and confirming password sends the password-confirmed language update.
      await chooseOption(trigger, 'fr')
      await screen.findByRole('dialog', { name: 'Confirm language change' })
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'fixture-password-2026' },
      })
      fireEvent.click(screen.getByTestId('password-confirmation-submit'))

      await waitFor(() =>
        expect(updateCompanyLanguage).toHaveBeenCalledWith(
          DEFAULT_COMPANY_ID,
          'fr',
          'confirm-lang-1'
        )
      )
      expect(trigger).toBeDisabled()
      expect(trigger).toHaveAttribute('aria-busy', 'true')

      await act(async () => {
        pendingUpdate.resolve({ ok: true, data: undefined, headers: new Headers() })
        await pendingUpdate.promise
      })

      await waitFor(() => expect(trigger).toBeEnabled())
      expect(trigger).not.toHaveAttribute('aria-busy')
      expect(refreshPlanning).toHaveBeenCalledWith({ fresh: true })
      expect(trigger).toHaveFocus()
    } finally {
      vi.doUnmock('@/i18n')
      vi.doUnmock('@/data/companyDataRequests')
      vi.resetModules()
      document.documentElement.lang = 'en'
      await compiled.cleanup()
    }
  })

  it('shows language as read-only text for viewers', () => {
    renderOptions(false)
    expect(screen.queryByRole('combobox', { name: 'Language' })).not.toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'English' })).toBeInTheDocument()
  })

  it('requires a reload dialog and reloads on unmount when post-commit refresh fails, and avoids bogus reload copy when uncertain refresh succeeds', async () => {
    vi.resetModules()
    const { compilePseudoLocaleI18n } = await import('@/test/pseudoLocaleI18n')
    const compiled = await compilePseudoLocaleI18n()
    const reloadPage = vi.fn()
    const updateCompanyLanguage = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        failure: { status: 503, message: 'Temporary database outage.' },
      })
      .mockResolvedValueOnce({ ok: true, data: undefined, headers: new Headers() })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ data: { confirmationId: 'confirm-lang-2' } }))
    )
    vi.doMock('@/i18n', () => compiled.i18n)
    vi.doMock('@/lib/reloadPage', () => ({ reloadPage }))
    vi.doMock('@/data/companyDataRequests', () => ({
      companyDataRequests: { updateCompanyLanguage },
    }))

    try {
      const { SettingsCompanyOptions: LocalizedOptions } = await import('./SettingsCompanySections')
      const { useStore: localizedStore } = await import('@/store/useStore')
      const { makeAppData, makeCompany } = await import('@/test/fixtures')
      const refreshPlanning = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)
      localizedStore.setState({
        activeCompanyId: DEFAULT_COMPANY_ID,
        data: makeAppData({ companies: [makeCompany({ id: DEFAULT_COMPANY_ID, language: 'en' })] }),
        planning: {
          ...localizedStore.getState().planning,
          phase: { kind: 'ready', lastWrite: null },
          revision: 1,
          context: { identity: 'test', companyId: DEFAULT_COMPANY_ID },
        },
        planningReadyForReplacement: () => true,
        suspendPlanningIntents: () => () => {},
        refreshPlanning,
        notice: null,
      })

      const { unmount } = render(
        <LocalizedOptions
          companyId={DEFAULT_COMPANY_ID}
          companyName="Wayne Enterprises"
          language="en"
          weekStartsOn={1}
          timezone="Europe/London"
          canEdit
          canChangeLanguage
          updateSetting={vi.fn().mockResolvedValue(undefined)}
        />
      )

      const trigger = screen.getByRole('combobox', { name: 'Language' })

      // 1) Uncertain 503 where refresh succeeds: surfaces the server failure without demanding a reload.
      await chooseOption(trigger, 'fr')
      await screen.findByRole('dialog', { name: 'Confirm language change' })
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'fixture-password-2026' },
      })
      fireEvent.click(screen.getByTestId('password-confirmation-submit'))

      await waitFor(() =>
        expect(localizedStore.getState().notice).toMatchObject({
          tone: 'error',
          message: 'Temporary database outage.',
        })
      )
      expect(screen.queryByTestId('company-language-reload-required')).not.toBeInTheDocument()
      expect(trigger).toBeEnabled()
      expect(reloadPage).not.toHaveBeenCalled()

      // 2) Committed update where refresh fails: locks the trigger, shows the Reload dialog, and reloads on unmount.
      await chooseOption(trigger, 'fr')
      await screen.findByRole('dialog', { name: 'Confirm language change' })
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'fixture-password-2026' },
      })
      fireEvent.click(screen.getByTestId('password-confirmation-submit'))

      expect(await screen.findByTestId('company-language-reload-required')).toHaveTextContent(
        /Reload the page before making more changes/i
      )
      expect(trigger).toBeDisabled()
      fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
      expect(reloadPage).toHaveBeenCalledTimes(1)

      unmount()
      expect(reloadPage).toHaveBeenCalledTimes(2)
    } finally {
      vi.doUnmock('@/i18n')
      vi.doUnmock('@/lib/reloadPage')
      vi.doUnmock('@/data/companyDataRequests')
      vi.resetModules()
      document.documentElement.lang = 'en'
      await compiled.cleanup()
    }
  })
})
