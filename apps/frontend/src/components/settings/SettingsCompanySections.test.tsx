import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsCompanyOptions } from './SettingsCompanySections'
import type { UpdateSetting } from './useSettingsViewModel'

const OPENED_AT = '2026-06-01T09:00:00.000Z'

const makeUpdateSetting = () => vi.fn<UpdateSetting>().mockResolvedValue(OPENED_AT)

function renderOptions(canEdit: boolean, updateSetting = makeUpdateSetting()) {
  render(options(canEdit, updateSetting))
  return updateSetting
}

function options(
  canEdit: boolean,
  updateSetting: UpdateSetting,
  companyName = 'Wayne Enterprises',
  updatedAt = OPENED_AT
) {
  return (
    <SettingsCompanyOptions
      companyName={companyName}
      updatedAt={updatedAt}
      weekStartsOn={1}
      timezone="Europe/London"
      canEdit={canEdit}
      updateSetting={updateSetting}
    />
  )
}

describe('SettingsCompanyOptions', () => {
  it('lets editors save a company name through the settings update action', async () => {
    const user = userEvent.setup()
    const updateSetting = renderOptions(true)

    const name = screen.getByRole('textbox', { name: 'Company name' })
    await user.clear(name)
    await user.type(name, 'Wayne Group')
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(updateSetting).toHaveBeenCalledWith({ name: 'Wayne Group' }, OPENED_AT)
  })

  it('saves the canonical name for decomposed accents and collapsed whitespace', async () => {
    const user = userEvent.setup()
    const updateSetting = renderOptions(true)

    await user.clear(screen.getByRole('textbox', { name: 'Company name' }))
    await user.type(screen.getByRole('textbox', { name: 'Company name' }), '  Jose\u0301   Wayne  ')
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(updateSetting).toHaveBeenCalledWith({ name: 'José Wayne' }, OPENED_AT)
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

    expect(updateSetting).toHaveBeenCalledWith({ name }, OPENED_AT)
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
    const updateSetting = makeUpdateSetting()
    const { rerender } = render(options(true, updateSetting))
    const input = screen.getByRole('textbox', { name: 'Company name' })

    await user.clear(input)
    await user.type(input, 'Wayne Group{Enter}')
    rerender(options(true, updateSetting, 'Wayne Group'))

    expect(updateSetting).toHaveBeenCalledWith({ name: 'Wayne Group' }, OPENED_AT)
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

  it('keeps the typed name and its first timestamp when the company changes while typing', async () => {
    const user = userEvent.setup()
    const updateSetting = makeUpdateSetting()
    const { rerender } = render(options(true, updateSetting))
    const input = screen.getByRole('textbox', { name: 'Company name' })

    await user.type(input, ' Group')
    // The empty region must already exist for a screen reader to announce the text put in it.
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()
    rerender(options(true, updateSetting, 'Wayne Global', '2026-06-01T09:05:00.000Z'))
    expect(status).toHaveTextContent('Current name: Wayne Global')
    await user.type(input, ' Ltd')
    expect(input).toHaveValue('Wayne Enterprises Group Ltd')
    await user.click(screen.getByRole('button', { name: 'Save name' }))

    expect(updateSetting).toHaveBeenCalledWith({ name: 'Wayne Enterprises Group Ltd' }, OPENED_AT)
  })

  it('shows a name changed elsewhere when nothing is typed', () => {
    const updateSetting = makeUpdateSetting()
    const { rerender } = render(options(true, updateSetting))

    rerender(options(true, updateSetting, 'Wayne Global', '2026-06-01T09:05:00.000Z'))

    expect(screen.getByRole('textbox', { name: 'Company name' })).toHaveValue('Wayne Global')
  })
})
