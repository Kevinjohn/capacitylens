import { Fragment, useEffect, useId, useRef } from 'react'
import type { SelectActions } from '@/components/ui/select'
import { Field } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useMarkFormDirty } from '@/components/common/formDirty'
import { RequiredFieldLabel } from './fieldLayout'
import type { Option } from './fieldTypes'
import { buildProductFieldLayoutProps } from './buildProductFieldLayoutProps'
import type { ProductFieldLayout } from './fieldTypes'

type SelectFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  options: Option[]
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  required?: boolean
  describedById?: string
  ariaLabel?: string
  testId?: string
  autoFocus?: boolean
  /** Opt-in compact row that stacks below the small viewport breakpoint. */
  layout?: ProductFieldLayout
}

type OptionGroup = { key?: string; label?: string; options: Option[] }

function buildOptionGroups(options: Option[]): OptionGroup[] {
  return options.reduce<OptionGroup[]>((groups, option) => {
    const previous = groups.at(-1)
    const key = option.groupKey ?? option.groupLabel
    if (previous && previous.key === key) previous.options.push(option)
    else {
      groups.push({
        ...(key ? { key } : {}),
        ...(option.groupLabel ? { label: option.groupLabel } : {}),
        options: [option],
      })
    }
    return groups
  }, [])
}

function SelectFieldOptions({
  optionGroups,
  disabled,
}: {
  optionGroups: OptionGroup[]
  disabled: boolean
}) {
  return optionGroups.map((group, index) => (
    <SelectGroup key={`${group.key ?? 'ungrouped'}-${index}`}>
      {group.label && <SelectLabel>{group.label}</SelectLabel>}
      {group.options.map((option) => (
        <Fragment key={option.value}>
          {option.separatorBefore && <SelectSeparator />}
          <SelectItem value={option.value} disabled={disabled || option.disabled === true}>
            {option.label}
          </SelectItem>
        </Fragment>
      ))}
    </SelectGroup>
  ))
}

function normalizeFlag(value: boolean | undefined): true | undefined {
  return value ? true : undefined
}

/** Renders a labelled select with field validation and layout options. */
export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
  invalid,
  required,
  describedById,
  ariaLabel,
  testId,
  autoFocus,
  layout = 'stacked',
}: SelectFieldProps) {
  const id = useId()
  const markDirty = useMarkFormDirty()
  const selectedOption = options.find((option) => option.value === value)
  const unresolvedValue = value !== '' && selectedOption === undefined
  const optionGroups = buildOptionGroups(options)
  return (
    <Field
      data-invalid={normalizeFlag(invalid)}
      data-disabled={normalizeFlag(disabled)}
      {...buildProductFieldLayoutProps(layout)}
    >
      <RequiredFieldLabel
        htmlFor={id}
        label={label}
        {...(required !== undefined ? { required } : {})}
      />
      <SelectFieldControl
        id={id}
        value={value}
        selectedValue={selectedOption || unresolvedValue ? value : null}
        selectedLabel={selectedOption?.label ?? placeholder ?? value}
        onChange={onChange}
        markDirty={markDirty}
        optionGroups={optionGroups}
        placeholder={placeholder}
        disabled={disabled === true}
        invalid={invalid}
        required={required}
        describedById={describedById}
        ariaLabel={ariaLabel}
        testId={testId}
        autoFocus={autoFocus}
      />
    </Field>
  )
}

type SelectFieldControlProps = {
  id: string
  value: string
  selectedValue: string | null
  selectedLabel: string | undefined
  onChange: (value: string) => void
  markDirty: () => void
  optionGroups: OptionGroup[]
  placeholder: string | undefined
  disabled: boolean
  invalid: boolean | undefined
  required: boolean | undefined
  describedById: string | undefined
  ariaLabel: string | undefined
  testId: string | undefined
  autoFocus: boolean | undefined
}

function SelectFieldControl({
  id,
  value,
  selectedValue,
  selectedLabel,
  onChange,
  markDirty,
  optionGroups,
  placeholder,
  disabled,
  invalid,
  required,
  describedById,
  ariaLabel,
  testId,
  autoFocus,
}: SelectFieldControlProps) {
  const actionsRef = useRef<SelectActions>(null)
  useEffect(() => {
    if (disabled) actionsRef.current?.close()
  }, [disabled])

  return (
    <Select
      value={selectedValue}
      disabled={disabled}
      actionsRef={actionsRef}
      onValueChange={(next) => {
        if (disabled || next === null) return
        if (next === value) return
        markDirty()
        onChange(next)
      }}
    >
      <SelectTrigger
        id={id}
        autoFocus={autoFocus}
        data-autofocus={autoFocus ? '' : undefined}
        className="w-full"
        data-placeholder={selectedValue === null ? '' : undefined}
        aria-required={normalizeFlag(required)}
        aria-invalid={normalizeFlag(invalid)}
        aria-describedby={invalid ? describedById : undefined}
        aria-label={ariaLabel}
        data-testid={testId}
      >
        <SelectValue
          placeholder={placeholder}
          data-placeholder={selectedValue === null ? '' : undefined}
        >
          {selectedLabel}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectFieldOptions optionGroups={optionGroups} disabled={disabled} />
      </SelectContent>
    </Select>
  )
}
