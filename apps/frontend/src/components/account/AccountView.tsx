import { KeyRoundIcon, LogOutIcon, Trash2Icon } from 'lucide-react'
import { SignOutButton } from '@/auth/SignOutButton'
import { useAuth } from '@/auth/authContext'
import { m } from '@/i18n'
import { DEFAULT_COLORS } from '@/lib/palette'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Avatar, ListPage } from '@/components/common/ui'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { SecuritySection } from '@/components/settings/SecuritySection'
import type { SecurityDialog } from '@/components/settings/SecuritySection'
import { EditDisplayNameDialog } from './EditDisplayNameDialog'

function AccountEmail({ email }: { email: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className="block truncate text-sm text-muted-foreground"
            tabIndex={0}
            aria-label={email}
          >
            {email}
          </span>
        }
      />
      <TooltipContent className="max-w-[min(20rem,calc(100vw-2rem))] break-all">
        {email}
      </TooltipContent>
    </Tooltip>
  )
}

function AccountActionRow({ description, children }: { description: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-3 py-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="sm:w-48 sm:shrink-0 [&_button]:justify-start [&_button]:sm:w-full">
        {children}
      </div>
      <p className="text-sm text-muted-foreground">{description}</p>
    </li>
  )
}

type AccountDialog = SecurityDialog | 'name'

/** Renders the signed-in person's identity and personal security controls outside company data. */
export function AccountView() {
  const { user, signOut, refreshAuth } = useAuth()
  const [activeDialog, setActiveDialog] = useState<AccountDialog>('none')
  const { name, email, image } = user ?? {}
  const displayName = name ?? (email ? undefined : m.account_local_identity())

  return (
    <ListPage title={m.account_title()} wide>
      <div className="space-y-8">
        <section aria-labelledby="account-identity-heading" className="space-y-3">
          <h2 id="account-identity-heading" className="text-base font-semibold text-ink">
            {m.account_identity_title()}
          </h2>
          <div
            className="flex flex-col items-start gap-3 border-y py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            data-testid="account-identity-row"
          >
            <div className="flex w-full min-w-0 items-center gap-3">
              <Avatar
                name={displayName ?? email ?? m.account_local_identity()}
                color={DEFAULT_COLORS.account}
                size={44}
                {...(image ? { imageUrl: image } : {})}
              />
              <div className="min-w-0">
                {displayName && (
                  <p className="text-base font-semibold wrap-anywhere text-ink">{displayName}</p>
                )}
                {email && <AccountEmail email={email} />}
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setActiveDialog('name')}
            >
              {m.account_edit_name()}
            </Button>
          </div>
        </section>

        <section aria-labelledby="account-security-heading" className="space-y-3">
          <h2 id="account-security-heading" className="text-base font-semibold text-ink">
            {m.account_security_title()}
          </h2>
          <ul className="divide-y border-y">
            <AccountActionRow description={m.account_password_description()}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setActiveDialog('password')}
              >
                <KeyRoundIcon aria-hidden="true" />
                {m.settings_security_change_password()}
              </Button>
            </AccountActionRow>
            <AccountActionRow description={m.account_sign_out_description()}>
              <SignOutButton
                size="sm"
                variant="outline"
                onSignOut={signOut}
                className="self-start sm:self-end"
              >
                <LogOutIcon aria-hidden="true" />
                {m.nav_sign_out()}
              </SignOutButton>
            </AccountActionRow>
            <AccountActionRow description={m.account_delete_description()}>
              <Button
                type="button"
                size="sm"
                variant="danger-soft"
                onClick={() => setActiveDialog('delete')}
              >
                <Trash2Icon aria-hidden="true" />
                {m.settings_security_delete_account()}
              </Button>
            </AccountActionRow>
          </ul>
        </section>
      </div>

      <SecuritySection
        activeDialog={activeDialog === 'name' ? 'none' : activeDialog}
        onClose={() => setActiveDialog('none')}
      />
      {activeDialog === 'name' && (
        <EditDisplayNameDialog
          currentName={name ?? ''}
          onClose={() => setActiveDialog('none')}
          onUpdated={refreshAuth}
        />
      )}
    </ListPage>
  )
}
