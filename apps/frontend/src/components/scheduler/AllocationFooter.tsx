import { m } from '@/i18n'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/common/dialogs'
import { RepeatedAllocationDeleteDialog } from './RepeatedAllocationDeleteDialog'
import { buildUndoShortcut } from '@/lib/keyboardShortcuts'
import type { AllocationDialogState } from './useAllocationDialogState'

type AllocationFooterProps = AllocationDialogState['footer']

/** Shows allocation form actions and validation status. */
export function AllocationFooter({
  editing,
  canEdit,
  pending,
  confirmDelete,
  setConfirmDelete,
  onDelete,
  onDuplicate,
  onClose,
}: AllocationFooterProps) {
  let deleteDialog = null
  if (!pending && confirmDelete && editing?.seriesId) {
    deleteDialog = (
      <RepeatedAllocationDeleteDialog
        onDeleteOne={() => onDelete('one')}
        onDeleteFuture={() => onDelete('future')}
        onCancel={() => setConfirmDelete(false)}
      />
    )
  } else if (!pending && confirmDelete) {
    deleteDialog = (
      <ConfirmDialog
        title={m.form_allocation_delete_title()}
        message={m.form_allocation_delete_message({ shortcut: buildUndoShortcut() })}
        onConfirm={() => onDelete('one')}
        onCancel={() => setConfirmDelete(false)}
      />
    )
  }
  return (
    <>
      {deleteDialog}
      <div className="w-full">
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center">
          {editing && canEdit && (
            <div className="flex gap-2">
              <Button
                size="sm"
                type="button"
                variant="danger-soft"
                disabled={pending}
                onClick={() => setConfirmDelete(true)}
              >
                {m.form_delete()}
              </Button>
              {!editing.seriesId && (
                <Button
                  size="sm"
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={onDuplicate}
                >
                  {m.form_allocation_duplicate()}
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-1 gap-2 sm:justify-end">
            <Button
              className="flex-1 sm:flex-none"
              size="sm"
              type="button"
              variant="outline"
              onClick={onClose}
            >
              {m.form_cancel()}
            </Button>
            {canEdit && (
              <Button className="flex-1 sm:flex-none" size="sm" type="submit" disabled={pending}>
                {m.form_save()}
              </Button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
