import { useCanEdit } from '@/auth/permissionContext'
import { m } from '@/i18n'
import { Archive, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

/** Shared add action with its accessible label. */
export function AddButton({
  label,
  onClick,
  testId,
}: {
  label: string
  onClick: () => void
  testId?: string
}) {
  if (!useCanEdit()) return null
  return (
    <Button size="sm" type="button" onClick={onClick} data-testid={testId}>
      <Plus data-icon="inline-start" />
      {label}
    </Button>
  )
}

/** Shared edit action with its accessible label. */
export function EditButton({
  label = m.form_edit(),
  onClick,
  testId,
}: {
  label?: string
  onClick: () => void
  testId?: string
}) {
  if (!useCanEdit()) return null
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={onClick}
      data-testid={testId}
    >
      <Pencil />
    </Button>
  )
}

/** Shared archive or permanent delete action with its accessible label. */
export function RemoveButton({
  removal,
  label,
  onClick,
  testId,
}: {
  removal: 'archive' | 'delete'
  label: string
  onClick: () => void
  testId?: string
}) {
  if (!useCanEdit()) return null
  return (
    <Button
      type="button"
      variant="ghost"
      className={
        removal === 'delete'
          ? 'text-danger hover:bg-danger-soft hover:text-danger-soft-ink'
          : 'text-muted-foreground'
      }
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={onClick}
      data-testid={testId}
    >
      {removal === 'archive' ? <Archive /> : <Trash2 />}
    </Button>
  )
}
