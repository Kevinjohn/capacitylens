import userEvent from '@testing-library/user-event'
import { loadPlanningData } from '@/test/fixtures'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { FormDialog, SelectField } from '@/components/common/ui'
import { useStore } from '@/store/useStore'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'

beforeEach(() => {
  loadPlanningData(createEmptyAppData())
  useStore.getState().clearFilters()
  useStore.setState({ dirtyForm: false, dirtyFormSources: new Set() })
})

const selectFieldOptions = [
  { value: 'a', label: 'Option A' },
  { value: 'b', label: 'Option B' },
  { value: 'c', label: 'Option C' },
]

describe('SelectField', () => {
  const options: typeof selectFieldOptions = selectFieldOptions
  it('renders all options', () => {
    render(<SelectField label="Pick one" value="a" onChange={vi.fn()} options={options} />)
    const select = screen.getByLabelText('Pick one')
    expect(select).toBeInTheDocument()
    expect(select.textContent).toBe('Option A')
    fireEvent.keyDown(screen.getByLabelText('Pick one'), { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: 'Option A' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Option B' })).toHaveAttribute('data-value', 'b')
    expect(screen.getByRole('option', { name: 'Option C' })).toBeInTheDocument()
  })
  it('calls onChange when an option is selected', async () => {
    const onChange = vi.fn()
    render(<SelectField label="Pick one" value="a" onChange={onChange} options={options} />)
    const select = screen.getByLabelText('Pick one')
    select.focus()
    fireEvent.keyDown(screen.getByLabelText('Pick one'), { key: 'ArrowDown' })
    await userEvent.click(screen.getByRole('option', { name: 'Option B' }))
    expect(onChange).toHaveBeenCalledWith('b')
  })
  it('opts into a responsive label-control row without changing the default layout', () => {
    const { rerender } = render(
      <SelectField label="Pick one" value="a" onChange={vi.fn()} options={options} />
    )
    expect(screen.getByLabelText('Pick one').closest('[data-slot="field"]')).not.toHaveAttribute(
      'data-product-layout'
    )

    rerender(
      <SelectField
        label="Pick one"
        value="a"
        onChange={vi.fn()}
        options={options}
        layout="label-control"
      />
    )
    expect(screen.getByLabelText('Pick one').closest('[data-slot="field"]')).toHaveAttribute(
      'data-product-layout',
      'label-control'
    )
  })
  it('renders an optional structural separator without creating another option', () => {
    const { baseElement } = render(
      <SelectField
        label="Grouped choices"
        value="internal"
        onChange={vi.fn()}
        options={[
          { value: 'internal', label: 'Internal' },
          { value: 'client', label: 'Client', separatorBefore: true },
        ]}
      />
    )

    fireEvent.keyDown(screen.getByLabelText('Grouped choices'), { key: 'ArrowDown' })
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(baseElement.querySelector('[data-slot="select-separator"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
  })
  it('renders contiguous options in accessible labelled groups', () => {
    render(
      <SelectField
        label="Activities"
        value="all-projects"
        onChange={vi.fn()}
        options={[
          { value: 'all-projects', label: 'Planning', groupLabel: 'All projects' },
          { value: 'project', label: 'Delivery', groupLabel: 'Project-specific' },
        ]}
      />
    )

    fireEvent.keyDown(screen.getByLabelText('Activities'), { key: 'ArrowDown' })
    expect(
      within(screen.getByRole('group', { name: 'All projects' })).getByRole('option', {
        name: 'Planning',
      })
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Project-specific' })).getByRole('option', {
        name: 'Delivery',
      })
    ).toBeInTheDocument()
  })

  it('keeps adjacent translated labels in one group when they share semantic identity', () => {
    render(
      <SelectField
        label="Semantic groups"
        value="planning"
        onChange={vi.fn()}
        options={[
          {
            value: 'planning',
            label: 'Planning',
            groupKey: 'all-projects',
            groupLabel: 'All projects',
          },
          {
            value: 'design',
            label: 'Design',
            groupKey: 'all-projects',
            groupLabel: 'Tous les projets',
          },
        ]}
      />
    )

    fireEvent.keyDown(screen.getByLabelText('Semantic groups'), { key: 'ArrowDown' })
    const group = screen.getByRole('group', { name: 'All projects' })
    expect(within(group).getByRole('option', { name: 'Planning' })).toBeInTheDocument()
    expect(within(group).getByRole('option', { name: 'Design' })).toBeInTheDocument()
    expect(within(screen.getByRole('listbox')).getAllByRole('group')).toHaveLength(1)
  })
  it('round-trips empty and sentinel-shaped option values without collision', async () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <SelectField
        label="Collision-safe"
        value=""
        onChange={onChange}
        options={[
          { value: '', label: 'None' },
          { value: '__capacitylens_empty__', label: 'Sentinel-shaped id' },
        ]}
      />
    )

    const select = screen.getByLabelText('Collision-safe')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    await userEvent.click(screen.getByRole('option', { name: 'Sentinel-shaped id' }))
    expect(onChange).toHaveBeenLastCalledWith('__capacitylens_empty__')

    rerender(
      <SelectField
        label="Collision-safe"
        value="__capacitylens_empty__"
        onChange={onChange}
        options={[
          { value: '', label: 'None' },
          { value: '__capacitylens_empty__', label: 'Sentinel-shaped id' },
        ]}
      />
    )
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    await userEvent.click(screen.getByRole('option', { name: 'None' }))
    expect(onChange).toHaveBeenLastCalledWith('')
  })
  it('preserves a value shaped like the retired internal prefix', async () => {
    const onChange = vi.fn()
    const value = '__capacitylens_option__:a'
    render(
      <SelectField
        label="Raw value"
        value="a"
        onChange={onChange}
        options={[
          { value: 'a', label: 'Option A' },
          { value, label: 'Prefix-shaped ID' },
        ]}
      />
    )
    const trigger = screen.getByRole('combobox', { name: 'Raw value' })
    trigger.focus()
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.click(await screen.findByRole('option', { name: 'Prefix-shaped ID' }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(value)
  })

  it('distinguishes an unset placeholder from a selectable empty-string value', async () => {
    const { rerender } = render(
      <SelectField
        label="Empty choice"
        value=""
        onChange={vi.fn()}
        options={options}
        placeholder="Choose"
      />
    )
    const trigger = screen.getByRole('combobox', { name: 'Empty choice' })
    expect(trigger).toHaveTextContent('Choose')
    expect(trigger).toHaveAttribute('data-placeholder')
    expect(within(trigger).getByText('Choose')).toHaveAttribute('data-placeholder')
    trigger.focus()
    await userEvent.keyboard('{ArrowDown}')
    for (const option of await screen.findAllByRole('option')) {
      expect(option).toHaveAttribute('aria-selected', 'false')
    }
    await userEvent.keyboard('{Escape}')
    rerender(
      <SelectField
        label="Empty choice"
        value=""
        onChange={vi.fn()}
        options={[{ value: '', label: 'None' }, ...options]}
        placeholder="Choose"
      />
    )
    expect(trigger).toHaveTextContent('None')
    expect(trigger).not.toHaveAttribute('data-placeholder')
    expect(within(trigger).getByText('None')).not.toHaveAttribute('data-placeholder')
    trigger.focus()
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(trigger).toHaveAttribute('aria-expanded', 'true'))
    expect(screen.getByRole('option', { name: 'None' })).toHaveAttribute('aria-selected', 'true')
  })

  it('marks a changed selection dirty inside a FormDialog', async () => {
    const onClose = vi.fn()
    render(
      <FormDialog title="Select dialog" onClose={onClose}>
        <SelectField label="Pick one" value="a" onChange={vi.fn()} options={options} />
      </FormDialog>
    )
    const select = screen.getByLabelText('Pick one')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    await userEvent.click(screen.getByRole('option', { name: 'Option B' }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })
  it('renders a placeholder option when provided', () => {
    render(
      <SelectField
        label="Choose"
        value=""
        onChange={vi.fn()}
        options={options}
        placeholder="-- Select --"
      />
    )
    expect(screen.getByText('-- Select --')).toBeInTheDocument()
  })
  it('surfaces a non-empty value that is absent from the supplied options', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <SelectField label="Unresolved" value="missing-id" onChange={onChange} options={options} />
    )
    expect(screen.getByLabelText('Unresolved')).toHaveTextContent('missing-id')
    expect(onChange).not.toHaveBeenCalled()

    rerender(
      <SelectField
        label="Unresolved"
        value="missing-id"
        onChange={onChange}
        options={options}
        placeholder="Unknown selection"
      />
    )
    expect(screen.getByLabelText('Unresolved')).toHaveTextContent('Unknown selection')
    expect(onChange).not.toHaveBeenCalled()
  })
  it('is disabled when disabled prop is true', () => {
    render(<SelectField label="Locked" value="a" onChange={vi.fn()} options={options} disabled />)
    expect(screen.getByLabelText('Locked')).toBeDisabled()
  })
  it('closes an open menu when disabled and does not restore it when re-enabled', async () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <SelectField label="Pick one" value="a" onChange={onChange} options={options} />
    )
    const select = screen.getByLabelText('Pick one')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: 'Option B' })).toBeInTheDocument()

    rerender(
      <SelectField label="Pick one" value="a" onChange={onChange} options={options} disabled />
    )
    expect(screen.queryByRole('option', { name: 'Option B' })).not.toBeInTheDocument()
    const disabledSelect = screen.getByLabelText('Pick one')
    expect(disabledSelect).toBe(select)
    fireEvent.keyDown(disabledSelect, { key: 'ArrowDown' })
    fireEvent.click(disabledSelect)
    expect(onChange).not.toHaveBeenCalled()

    rerender(<SelectField label="Pick one" value="a" onChange={onChange} options={options} />)
    expect(screen.queryByRole('option', { name: 'Option B' })).not.toBeInTheDocument()
    const enabledSelect = screen.getByLabelText('Pick one')
    expect(enabledSelect).toBe(select)
    enabledSelect.focus()
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(enabledSelect).toHaveAttribute('aria-expanded', 'true'))
    expect(screen.getByRole('option', { name: 'Option B' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('option', { name: 'Option B' }))
    expect(onChange).toHaveBeenCalledWith('b')
  })
})
