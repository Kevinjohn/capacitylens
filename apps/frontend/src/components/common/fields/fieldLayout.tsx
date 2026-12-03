import { FieldLabel } from '@/components/ui/field'
import { m } from '@/i18n'

/** Marks a required field label while preserving its accessible name. */
export function RequiredFieldLabel({
  label,
  required,
  htmlFor,
}: {
  label: string
  required?: boolean
  htmlFor: string
}) {
  return (
    <div className="flex items-center gap-1">
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      {/* leading-none keeps the asterisk from making a required label taller than an optional one beside it. */}
      {required && (
        <span aria-hidden="true" className="leading-none text-danger" title={m.field_required()}>
          *
        </span>
      )}
    </div>
  )
}

/** Place at the bottom of a form to explain the asterisk + red accent convention. */
export function RequiredLegend() {
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-medium text-danger">*</span> {m.field_required_legend()}
    </p>
  )
}
