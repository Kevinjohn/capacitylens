import { useId } from 'react'
import { Field, FieldLabel } from '@/components/ui/field'
import { SegmentedControl } from '@/components/common/SegmentedControl'
import type {
  SegmentedDensity,
  SegmentedGeometry,
  SegmentedOption,
} from '@/components/common/SegmentedControl'
import { buildProductFieldLayoutProps } from './buildProductFieldLayoutProps'
import type { ProductFieldLayout } from './fieldTypes'

/** Labelled segmented option set that shares the product field layouts. */
export function SegmentedField<T extends string | number>({
  label,
  value,
  onChange,
  options,
  ariaLabel,
  geometry = 'gapped',
  fullWidth = false,
  density = 'default',
  disabled = false,
  layout = 'stacked',
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: SegmentedOption<T>[]
  /** Optional accessible name when it intentionally differs from the visible label. */
  ariaLabel?: string
  /** Visual relationship between items. */
  geometry?: SegmentedGeometry
  /** Give every option an equal-width cell across the available track width. */
  fullWidth?: boolean
  /** Named label spacing treatment. */
  density?: SegmentedDensity
  /** Disable every segment while preserving the selected value. */
  disabled?: boolean
  /** Opt-in compact row that stacks below the small viewport breakpoint. */
  layout?: ProductFieldLayout
}) {
  const labelId = useId()
  return (
    <Field {...buildProductFieldLayoutProps(layout)}>
      <FieldLabel id={labelId}>{label}</FieldLabel>
      <SegmentedControl
        value={value}
        onChange={onChange}
        options={options}
        {...(ariaLabel ? { ariaLabel } : { ariaLabelledby: labelId })}
        geometry={geometry}
        fullWidth={fullWidth}
        density={density}
        disabled={disabled}
        variant="recessed"
      />
    </Field>
  )
}
