import { MIN_PASSWORD_LENGTH } from '@capacitylens/shared/domain/password'
import { m } from '@/i18n'
import { FormButtons, FormDialog, RequiredLegend, TextField } from '@/components/common/ui'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Link } from 'react-router'
import { usePermissionStatus, useRole } from '@/auth/permissionContext'
import { useSecurityViewModel } from './useSecurityViewModel'

type ViewModel = ReturnType<typeof useSecurityViewModel>

function PasswordForm({ viewModel }: { viewModel: ViewModel }) {
  const { fieldError, password } = viewModel
  return (
    <>
      <TextField
        label={m.settings_security_current_password()}
        type="password"
        maxLength={null}
        autoComplete="current-password"
        autoFocus
        required
        layout="label-control"
        value={password.currentPassword}
        onChange={password.setCurrentPassword}
        invalid={fieldError.errorField === 'current'}
        describedById={fieldError.errorId}
      />
      <TextField
        label={m.settings_security_new_password()}
        type="password"
        maxLength={null}
        autoComplete="new-password"
        required
        layout="label-control"
        minLength={MIN_PASSWORD_LENGTH}
        value={password.newPassword}
        onChange={password.setNewPassword}
        invalid={fieldError.errorField === 'new'}
        describedById={fieldError.errorId}
      />
      <TextField
        label={m.settings_security_confirm_password()}
        type="password"
        maxLength={null}
        autoComplete="new-password"
        required
        layout="label-control"
        value={password.confirmPassword}
        onChange={password.setConfirmPassword}
        invalid={fieldError.errorField === 'confirm'}
        describedById={fieldError.errorId}
      />
      <FieldError id={fieldError.errorId}>{fieldError.error}</FieldError>
      <RequiredLegend />
    </>
  )
}

/**
 * The outcome of a committed password change or account deletion. The session has already ended,
 * so continuing, or dismissing the dialog, reloads into sign-in.
 */
function CompletedDialog({ title, viewModel }: { title: string; viewModel: ViewModel }) {
  return (
    <FormDialog
      title={title}
      onClose={viewModel.continueToSignIn}
      onSubmit={viewModel.continueToSignIn}
      warnOnDirty={false}
      footer={
        <Button size="sm" type="submit" autoFocus>
          {m.reset_go_signin()}
        </Button>
      }
    >
      <p role="status" className="text-sm text-ok" data-testid="security-completed">
        {viewModel.completed?.message}
      </p>
    </FormDialog>
  )
}

function PasswordDialog({ onClose, viewModel }: { onClose: () => void; viewModel: ViewModel }) {
  const password = viewModel.password
  if (viewModel.completed?.kind === 'password') {
    return <CompletedDialog title={m.settings_security_change_password()} viewModel={viewModel} />
  }
  return (
    <FormDialog
      title={m.settings_security_change_password()}
      onClose={onClose}
      onSubmit={() => void password.submit()}
      warnOnDirty={false}
      footer={
        <FormButtons
          onCancel={onClose}
          submitLabel={m.settings_security_change_password()}
          disabled={
            viewModel.busy ||
            !password.currentPassword ||
            !password.newPassword ||
            !password.confirmPassword
          }
        />
      }
    >
      <PasswordForm viewModel={viewModel} />
    </FormDialog>
  )
}

function OwnerDeletionDialog({ onClose }: { onClose: () => void }) {
  return (
    <FormDialog
      title={m.settings_security_delete_account()}
      onClose={onClose}
      warnOnDirty={false}
      footer={
        <>
          <Button size="sm" type="button" variant="outline" onClick={onClose}>
            {m.form_cancel()}
          </Button>
          <Button
            size="sm"
            render={
              <Link to="/team" onClick={onClose}>
                {m.settings_security_go_to_team()}
              </Link>
            }
          />
        </>
      }
    >
      <p className="text-sm" data-testid="security-delete-owner">
        {m.settings_security_err_delete_owner()}
      </p>
    </FormDialog>
  )
}

function DeleteAccountDialog({
  onClose,
  viewModel,
}: {
  onClose: () => void
  viewModel: ViewModel
}) {
  const { deletion, fieldError } = viewModel
  const role = useRole()
  const permissionStatus = usePermissionStatus()
  if (viewModel.completed?.kind === 'deletion') {
    return <CompletedDialog title={m.settings_security_delete_account()} viewModel={viewModel} />
  }
  // The server still refuses a sole Owner (E_ACCESS_CONTROL_LAST_OWNER); this only saves the
  // Owner a password confirmation that could not succeed.
  if (permissionStatus === 'resolved' && role === 'owner') {
    return <OwnerDeletionDialog onClose={onClose} />
  }
  return (
    <FormDialog
      title={m.settings_security_delete_account()}
      description={m.settings_security_delete_account_description()}
      onClose={onClose}
      onSubmit={() => void deletion.submit()}
      warnOnDirty={false}
      footer={
        <>
          <Button size="sm" type="button" variant="outline" onClick={onClose}>
            {m.form_cancel()}
          </Button>
          <Button
            size="sm"
            type="submit"
            variant="destructive"
            disabled={viewModel.busy || !deletion.currentPassword}
          >
            {m.settings_security_delete_account()}
          </Button>
        </>
      }
    >
      <TextField
        label={m.settings_security_current_password()}
        type="password"
        maxLength={null}
        autoComplete="current-password"
        autoFocus
        required
        layout="label-control"
        value={deletion.currentPassword}
        onChange={deletion.setCurrentPassword}
        invalid={fieldError.errorField === 'current'}
        describedById={fieldError.errorId}
      />
      <FieldError id={fieldError.errorId}>{fieldError.error}</FieldError>
      <RequiredLegend />
    </FormDialog>
  )
}

/** Security dialogs available to a signed-in identity. */
export type SecurityDialog = 'none' | 'password' | 'delete'

function ActiveSecurityDialog({
  activeDialog,
  onClose,
}: {
  activeDialog: Exclude<SecurityDialog, 'none'>
  onClose: () => void
}) {
  const viewModel = useSecurityViewModel()
  return activeDialog === 'password' ? (
    <PasswordDialog onClose={onClose} viewModel={viewModel} />
  ) : (
    <DeleteAccountDialog onClose={onClose} viewModel={viewModel} />
  )
}

/** Presents one security dialog and scopes its inputs and request to that opening. */
export function SecuritySection({
  activeDialog,
  onClose,
}: {
  activeDialog: SecurityDialog
  onClose: () => void
}) {
  if (activeDialog === 'none') return null
  return <ActiveSecurityDialog key={activeDialog} activeDialog={activeDialog} onClose={onClose} />
}
