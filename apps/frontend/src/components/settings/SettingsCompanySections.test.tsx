import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsCompanyOptions } from './SettingsCompanySections'

function renderOptions(canEdit: boolean, updateSetting = vi.fn().mockResolvedValue(undefined)) {
  render(
    <SettingsCompanyOptions
      companyName="Wayne Enterprises"
      weekStartsOn={1}
      timezone="Europe/London"
      canEdit={canEdit}
      updateSetting={updateSetting}
    />
  )
  return updateSetting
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
})
