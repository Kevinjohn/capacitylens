import { useId, useState } from 'react'
import {
  MAX_NAME_LENGTH,
  countUnicodeCharacters,
  normalizeUserText,
  parseUserName,
} from '@capacitylens/shared/lib/strings'
import { authApi } from '@/auth/authApi'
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
  const [busy, setBusy] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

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

  const handleChange = (value: string) => {
    setName(value)
    if (apiError !== null) setApiError(null)
  }

  const handleSubmit = async () => {
    if (busy || canonicalName === null || canonicalName === currentName) return
    setBusy(true)
    setApiError(null)
    try {
      const result = await authApi.updateAccount({ name: canonicalName })
      if (result.error) {
        setApiError(result.error.message)
        return
      }
      await onUpdated()
      onClose()
      useStore.getState().setNotice(m.account_edit_name_updated())
    } catch (error) {
      setApiError(resolveErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <FormDialog
      title={m.account_edit_name_title()}
      onClose={onClose}
      onSubmit={() => void handleSubmit()}
      warnOnDirty={false}
      footer={
        <FormButtons
          onCancel={onClose}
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
