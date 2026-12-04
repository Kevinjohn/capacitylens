import { useEffect, useId, useRef, useState } from 'react'
import {
  MAX_NAME_LENGTH,
  countUnicodeCharacters,
  normalizeUserText,
  parseUserName,
} from '@capacitylens/shared/lib/strings'
import { AUTH_STATUS_QUERY_KEY, queryClient } from '@/api/queryClient'
import { authApi } from '@/auth/authApi'
import type { AuthStatusResult } from '@/auth/authStatus'
import { FormButtons, FormDialog, TextField } from '@/components/common/ui'
import { FieldError } from '@/components/ui/field'
import { m } from '@/i18n'
import { resolveErrorMessage } from '@/lib/errorMessage'
import { useStore } from '@/store/useStore'

interface EditDisplayNameDialogProps {
  currentName: string
  onClose: () => void
  onUpdated: () => Promise<void>
}

/** Lets the signed-in person update their own display name from `/account`. */
export function EditDisplayNameDialog({
  currentName,
  onClose,
  onUpdated,
}: EditDisplayNameDialogProps) {
  const errorId = useId()
  const [name, setName] = useState(currentName)
  const [shownName, setShownName] = useState(currentName)
  const [busy, setBusy] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const mountedRef = useRef(true)
  const inFlightRef = useRef(false)

  useEffect(
    () => () => {
      mountedRef.current = false
    },
    []
  )

  // A background auth recheck replaces an untouched draft without enabling Save on a stale value.
  if (shownName !== currentName) {
    setShownName(currentName)
    if (name === shownName) setName(currentName)
  }

  const canonicalName = parseUserName(name)
  const validationError =
    canonicalName === null && name !== currentName
      ? !name.trim()
        ? m.validation_name_required()
        : countUnicodeCharacters(normalizeUserText(name)) > MAX_NAME_LENGTH
          ? m.validation_text_too_long()
          : m.validation_text_invalid()
      : null
  const displayError = apiError ?? validationError
  const unchanged = canonicalName === null || canonicalName === currentName
  const submitDisabled = busy || unchanged

  const handleClose = () => {
    if (busy || inFlightRef.current) return
    onClose()
  }

  const handleChange = (value: string) => {
    setName(value)
    if (apiError !== null) setApiError(null)
  }

  const handleSubmit = async () => {
    if (inFlightRef.current || busy || canonicalName === null || canonicalName === currentName) {
      return
    }
    inFlightRef.current = true
    setBusy(true)
    setApiError(null)
    try {
      const result = await authApi.updateAccount({ name: canonicalName })
      if (result.error) {
        if (mountedRef.current) setApiError(result.error.message)
        return
      }
      const savedName = result.data?.name ?? canonicalName
      // Publish the server-confirmed name into the cached auth snapshot before refreshing so a
      // transient bootstrap failure under `keep-previous` cannot leave a stale name behind.
      queryClient.setQueryData<AuthStatusResult>(AUTH_STATUS_QUERY_KEY, (previous) =>
        previous?.kind === 'pass'
          ? { ...previous, user: { ...previous.user, name: savedName } }
          : previous
      )
      await onUpdated()
      if (!mountedRef.current) return
      onClose()
      useStore.getState().setNotice(m.account_edit_name_updated())
    } catch (error) {
      if (mountedRef.current) setApiError(resolveErrorMessage(error))
    } finally {
      inFlightRef.current = false
      if (mountedRef.current) setBusy(false)
    }
  }

  return (
    <FormDialog
      title={m.account_edit_name_title()}
      onClose={handleClose}
      onSubmit={() => void handleSubmit()}
      warnOnDirty={false}
      footer={
        <FormButtons
          onCancel={handleClose}
          submitLabel={m.account_edit_name_save()}
          disabled={submitDisabled}
        />
      }
    >
      <p className="text-sm text-muted-foreground">{m.account_edit_name_description()}</p>
      <TextField
        label={m.account_edit_name_label()}
        autoComplete="name"
        autoFocus
        required
        disabled={busy}
        layout="label-control"
        value={name}
        onChange={handleChange}
        invalid={displayError !== null}
        {...(displayError ? { describedById: errorId } : {})}
      />
      <FieldError id={errorId}>{displayError}</FieldError>
    </FormDialog>
  )
}
