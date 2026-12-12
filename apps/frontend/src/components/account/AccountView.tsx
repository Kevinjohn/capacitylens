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
    <li className="flex flex-col items-start gap-2 py-3 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <p className="text-sm text-muted-foreground sm:py-1">{description}</p>
      <div className="sm:max-w-60 sm:shrink-0">{children}</div>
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
      <div className="divide-y rounded-lg border bg-card">
        <section aria-labelledby="account-identity-heading" className="space-y-3 px-4 py-4 sm:px-5">
          <h2 id="account-identity-heading" className="text-base font-semibold text-ink">
            {m.account_identity_title()}
          </h2>
          <div
            className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            data-testid="account-identity-row"
          >
            <div className="flex w-full min-w-0 items-center gap-3">
              <Avatar
                name={displayName ?? email ?? m.account_local_identity()}
                color={DEFAULT_COLORS.account}
                size={36}
                {...(image ? { imageUrl: image } : {})}
              />
              <div className="min-w-0">
                {displayName && (
                  <p className="text-sm font-medium wrap-anywhere text-ink">{displayName}</p>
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

        <section aria-labelledby="account-security-heading" className="px-4 py-4 sm:px-5">
          <h2 id="account-security-heading" className="text-base font-semibold text-ink">
            {m.account_security_title()}
          </h2>
          <ul className="divide-y">
            <AccountActionRow description={m.account_password_description()}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setActiveDialog('password')}
              >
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
