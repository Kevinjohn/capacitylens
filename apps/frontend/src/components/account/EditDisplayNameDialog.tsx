import { useEffect, useId, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  MAX_NAME_LENGTH,
  countUnicodeCharacters,
  normalizeUserText,
  parseUserName,
} from '@capacitylens/shared/lib/strings'
import {
  AUTH_STATUS_QUERY_KEY,
  api,
  invalidateTeamQueries,
  requestMutation,
} from '@/api/queryClient'
import type { AuthStatusResult } from '@/auth/authStatus'
import { FormButtons, FormDialog, RequiredLegend, TextField } from '@/components/common/ui'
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
  const queryClient = useQueryClient()
  const updateAccount = useMutation(api.api.account.update.mutationOptions())
  const [name, setName] = useState(currentName)
  const [shownName, setShownName] = useState(currentName)
  const [busy, setBusy] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const mountedRef = useRef(true)
  const inFlightRef = useRef(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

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
  const hasUnsavedChanges = !busy && canonicalName !== currentName && name !== currentName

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
      const result = await requestMutation(updateAccount.mutateAsync, {
        body: { name: canonicalName },
      })
      if (!result.ok) {
        if (mountedRef.current) setApiError(result.failure.message ?? m.error_unexpected())
        return
      }
      const savedName = result.data.data.name || canonicalName
      // Publish the server-confirmed name into the cached auth snapshot before refreshing so a
      // transient bootstrap failure under `keep-previous` cannot leave a stale name behind.
      queryClient.setQueryData<AuthStatusResult>(AUTH_STATUS_QUERY_KEY, (previous) =>
        previous?.kind === 'pass'
          ? { ...previous, user: { ...previous.user, name: savedName } }
          : previous
      )
      void invalidateTeamQueries(queryClient)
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
      description={m.account_edit_name_description()}
      dirty={hasUnsavedChanges}
      onClose={handleClose}
      onSubmit={() => void handleSubmit()}
      footer={
        <FormButtons
          onCancel={handleClose}
          submitLabel={m.account_edit_name_save()}
          disabled={submitDisabled}
        />
      }
    >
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
      <RequiredLegend />
    </FormDialog>
  )
}
