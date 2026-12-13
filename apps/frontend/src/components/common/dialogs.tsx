import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { restoreFocus } from './focus'
import { FormDirtyContext } from './formDirty'

function hasOpenNestedOverlay(): boolean {
  return (
    document.querySelector(
      '[data-slot="popover-content"][data-open], [data-slot="select-content"][data-open]'
    ) !== null
  )
}

/** Provides the shared dialog title, body, and dismissal behaviour. */
export function FormDialog({
  title,
  description,
  onClose,
  onSubmit,
  children,
  footer,
  warnOnDirty = true,
  pinFooter = false,
  dirty,
  onEdit,
}: {
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  /** Wraps body and footer in a form; it always suppresses implicit page navigation. */
  onSubmit?: () => void
  children: ReactNode
  footer?: ReactNode
  /** Disable for confirmation-only dialogs whose inputs are a gate, not savable form data. */
  warnOnDirty?: boolean
  /** Keeps the form actions visible while only the form body scrolls. */
  pinFooter?: boolean
  /** Overrides internal edit tracking when the caller derives whether the form has unsaved changes. */
  dirty?: boolean
  /** Called for every form edit, including edits after the form is already dirty. */
  onEdit?: () => void
}) {
  const { markDirty, requestClose } = useFormDialogViewModel({
    warnOnDirty,
    controlledDirty: dirty,
    onEdit,
    onClose,
  })

  const descriptionId = useId()
  const popupRef = useRef<HTMLDivElement>(null)

  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        if (open) return
        if (
          details.reason === 'outside-press' &&
          (hasOpenNestedOverlay() || ('ctrlKey' in details.event && details.event.ctrlKey))
        ) {
          details.cancel()
          return
        }
        requestClose()
      }}
    >
      <DialogContent
        ref={popupRef}
        showCloseButton={false}
        aria-modal="true"
        aria-describedby={description ? descriptionId : undefined}
        className={
          pinFooter
            ? 'max-h-[90dvh] max-w-md flex flex-col gap-0 overflow-hidden p-0'
            : 'max-h-[90dvh] max-w-md grid-cols-[minmax(0,1fr)] gap-0 overflow-y-auto p-0'
        }
        initialFocus={(interactionType) => {
          const popup = popupRef.current
          const active = document.activeElement
          // Base UI resolves initialFocus in a microtask after layout effects and then schedules
          // a requestAnimationFrame focus call. If focus has already moved to a control inside the
          // dialog before that microtask runs, skip initial focus so the animation frame cannot
          // yank focus back to the first field mid-interaction.
          if (popup && active && active !== popup && popup.contains(active)) {
            return false
          }
          return interactionType === 'touch' ? popup : true
        }}
        finalFocus={false}
      >
        <DialogHeader className="border-b px-4 py-3 text-left">
          <DialogTitle className="text-base">{title}</DialogTitle>
          {description && <DialogDescription id={descriptionId}>{description}</DialogDescription>}
        </DialogHeader>
        <DialogForm onSubmit={onSubmit} markDirty={markDirty} footer={footer} pinFooter={pinFooter}>
          {children}
        </DialogForm>
      </DialogContent>
    </Dialog>
  )
}

function useFormDialogViewModel({
  warnOnDirty,
  controlledDirty,
  onEdit,
  onClose,
}: {
  warnOnDirty: boolean
  controlledDirty: boolean | undefined
  onEdit: (() => void) | undefined
  onClose: () => void
}) {
  const setNotice = useStore((state) => state.setNotice)
  const setDirtyFormSource = useStore((state) => state.setDirtyFormSource)
  const [dirtySource] = useState(() => Symbol('dialog-dirty'))
  const [invoker] = useState(() => document.activeElement as HTMLElement | null)

  const [uncontrolledDirty, setUncontrolledDirty] = useState(false)
  const dirty = controlledDirty ?? uncontrolledDirty
  const dirtyRef = useRef(dirty)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  const markDirty = useCallback(() => {
    onEdit?.()
    if (controlledDirty !== undefined || !warnOnDirty || dirtyRef.current) return
    // React can surface one native edit through both input and change capture before the dirty
    // state re-renders. Flip the live dirty warning immediately so one edit publishes one dirty transition.
    dirtyRef.current = true
    setDirtyFormSource({ source: dirtySource, dirty: true })
    setUncontrolledDirty(true)
  }, [controlledDirty, dirtySource, warnOnDirty, onEdit, setDirtyFormSource])
  // Publish this FormDialog's contribution so global beforeunload and shortcut dirty warnings aggregate every open
  // owner. Cleanup releases only this token; a clean overlapping FormDialog cannot clear another form.
  useEffect(() => {
    setDirtyFormSource({ source: dirtySource, dirty: warnOnDirty && dirty })
  }, [dirty, dirtySource, warnOnDirty, setDirtyFormSource])
  useEffect(
    () => () => setDirtyFormSource({ source: dirtySource, dirty: false }),
    [dirtySource, setDirtyFormSource]
  )
  useEffect(() => () => restoreFocus(invoker), [invoker])

  const requestClose = () => {
    // `dirtyRef` flips synchronously in markDirty, before the dirty state has re-rendered. Reading it
    // here closes that one-render escape hatch.
    const isDirty = controlledDirty ?? dirtyRef.current
    if (warnOnDirty && isDirty) {
      setNotice(m.dialog_unsaved_changes())
      return
    }
    onClose()
  }
  return { markDirty, requestClose }
}

function DialogForm({
  onSubmit,
  markDirty,
  footer,
  pinFooter,
  children,
}: {
  onSubmit: (() => void) | undefined
  markDirty: () => void
  footer: ReactNode | undefined
  pinFooter: boolean
  children: ReactNode
}) {
  return (
    <FormDirtyContext.Provider value={markDirty}>
      <form
        className={pinFooter ? 'flex min-h-0 flex-1 flex-col' : undefined}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit?.()
        }}
        onInputCapture={markDirty}
        onChangeCapture={markDirty}
        onClickCapture={(event) => {
          const toggle = (event.target as HTMLElement).closest(
            '[aria-pressed],[role="radio"],[role="switch"]'
          )
          if (toggle && !toggle.hasAttribute('data-form-dirty-managed')) markDirty()
        }}
      >
        {pinFooter ? (
          // Firefox otherwise puts the scroll container between the last action and the first field.
          <div tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex min-w-0 flex-col gap-3 p-4">{children}</div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-3 p-4">{children}</div>
        )}
        {footer && (
          <DialogFooter
            className={pinFooter ? 'shrink-0 border-t px-4 py-3' : 'border-t px-4 py-3'}
          >
            {footer}
          </DialogFooter>
        )}
      </form>
    </FormDirtyContext.Provider>
  )
}

/** Requires an explicit choice before a consequential action proceeds. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = m.form_delete(),
  cancelLabel = m.form_cancel(),
  confirmVariant = 'danger-soft',
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string
  message: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  confirmVariant?: 'danger-soft' | 'default'
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <AlertDialog
      open
      onOpenChange={(open, details) => {
        if (open) return
        if (busy) {
          details.cancel()
          return
        }
        onCancel()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription render={<div>{message}</div>} />
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{cancelLabel}</AlertDialogCancel>
          <Button type="button" variant={confirmVariant} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Confirms saving a form whose end date falls before the company's current date. */
export function PastEndDateConfirmDialog({
  busy = false,
  onConfirm,
  onCancel,
}: {
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <ConfirmDialog
      title={m.form_past_end_date_title()}
      message={m.form_past_end_date_message()}
      confirmLabel={m.form_yes()}
      cancelLabel={m.form_no()}
      confirmVariant="default"
      busy={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
