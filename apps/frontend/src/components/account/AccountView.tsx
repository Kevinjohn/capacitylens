import { SignOutButton } from '@/auth/SignOutButton'
import { useAuth } from '@/auth/authContext'
import { m } from '@/i18n'
import { DEFAULT_COLORS } from '@/lib/palette'
import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { Avatar, ListPage } from '@/components/common/ui'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { SecuritySection } from '@/components/settings/SecuritySection'
import type { SecurityDialog } from '@/components/settings/SecuritySection'
import { SettingsSection } from '@/components/settings/SettingsSection'
import { EditDisplayNameDialog } from './EditDisplayNameDialog'

function resolveIdentity(auth: ReturnType<typeof useAuth>) {
  const identity = auth.user
  return {
    name: identity?.name ?? identity?.email ?? m.account_local_identity(),
    email: identity?.email,
    imageUrl: auth.user?.image ?? undefined,
  }
}

function EmailCell({ email }: { email: string | undefined }) {
  return (
    <td className="max-w-52 py-2 px-4 text-xs text-muted-foreground">
      {email && (
        <Tooltip>
          <TooltipTrigger
            render={
              <span className="block truncate" tabIndex={0} aria-label={email}>
                {email}
              </span>
            }
          />
          <TooltipContent className="max-w-[min(20rem,calc(100vw-2rem))] break-all">
            {email}
          </TooltipContent>
        </Tooltip>
      )}
    </td>
  )
}

type AccountDialog = SecurityDialog | 'name'

/** Renders the signed-in person's identity and personal security controls outside company data. */
export function AccountView() {
  const auth = useAuth()
  const { name, email, imageUrl } = resolveIdentity(auth)
  const [activeDialog, setActiveDialog] = useState<AccountDialog>('none')

  return (
    <ListPage title={m.account_title()} wide>
      <div className="flex flex-col gap-6">
        <SettingsSection title={m.account_identity_title()} help={m.account_identity_help()}>
          <div className="max-w-full overflow-x-auto rounded-md border bg-card">
            <table className="w-full min-w-[41rem] text-sm">
              <caption className="sr-only">{m.account_identity_title()}</caption>
              <thead>
                <tr className="border-b text-left text-xs font-medium text-muted-foreground">
                  <th scope="col" className="py-2 px-4 font-medium">
                    <span className="sr-only">{m.account_col_avatar()}</span>
                  </th>
                  <th scope="col" className="py-2 px-4 font-medium">
                    {m.settings_member_col_name()}
                  </th>
                  <th scope="col" className="py-2 px-4 font-medium">
                    {m.settings_member_col_email()}
                  </th>
                  <th scope="col" className="py-2 px-4 text-right font-medium">
                    {m.settings_member_col_actions()}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr data-testid="account-identity-row">
                  <td className="py-2 px-4">
                    <Avatar
                      name={name}
                      color={DEFAULT_COLORS.account}
                      {...(imageUrl ? { imageUrl } : {})}
                    />
                  </td>
                  <td className="max-w-52 py-2 px-4 font-medium text-ink whitespace-nowrap">
                    <span className="block truncate" title={name}>
                      {name}
                    </span>
                  </td>
                  <EmailCell email={email} />
                  <td className="py-2 px-4 text-right whitespace-nowrap">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveDialog('name')}
                      >
                        {m.account_edit_name()}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveDialog('password')}
                      >
                        {m.settings_security_change_password()}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveDialog('delete')}
                      >
                        {m.settings_security_delete_account()}
                      </Button>
                      <SignOutButton size="sm" variant="danger-soft" onSignOut={auth.signOut}>
                        <LogOut data-icon="inline-start" />
                        {m.nav_sign_out()}
                      </SignOutButton>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </SettingsSection>
        <SecuritySection
          activeDialog={activeDialog === 'name' ? 'none' : activeDialog}
          onClose={() => setActiveDialog('none')}
        />
        {activeDialog === 'name' && (
          <EditDisplayNameDialog
            currentName={auth.user?.name ?? ''}
            onClose={() => setActiveDialog('none')}
            onUpdated={auth.refreshAuth}
          />
        )}
      </div>
    </ListPage>
  )
}
