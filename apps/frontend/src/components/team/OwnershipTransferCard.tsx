import { useLayoutEffect, useRef, useState } from 'react'
import { m } from '@/i18n'
import { useAuth } from '@/auth/authContext'
import { useStore } from '@/store/useStore'
import { FormDialog } from '@/components/common/ui'
import { SelectField } from '@/components/common/fields/SelectField'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useOwnershipTransfer } from './useOwnershipTransfer'
import type { OwnershipTransferViewModel } from './useOwnershipTransfer'
import { PasswordConfirmationDialog } from '@/auth/PasswordConfirmationDialog'

function TransferForm({
  viewModel,
  selected,
  setSelected,
  onTransfer,
}: {
  viewModel: OwnershipTransferViewModel
  selected: string
  setSelected: (value: string) => void
  onTransfer: (value: string) => void
}) {
  const selectedMember = viewModel.candidates.find((member) => member.userId === selected)
  return (
    <div className="flex flex-col gap-3">
      <SelectField
        label={m.ownership_transfer_nominee_label()}
        value={selected}
        onChange={setSelected}
        options={viewModel.candidates.map((member) => ({
          value: member.userId,
          label: member.name ?? member.email ?? member.userId,
        }))}
        placeholder={m.ownership_transfer_nominee_placeholder()}
        testId="ownership-transfer-nominee"
      />
      {selectedMember && (
        <p className="text-sm text-muted-foreground" data-testid="ownership-transfer-confirmation">
          {m.ownership_transfer_confirmation()}
        </p>
      )}
      <div>
        <Button
          type="button"
          size="sm"
          disabled={viewModel.busy || selectedMember === undefined}
          data-testid="ownership-transfer-complete"
          onClick={() => onTransfer(selected)}
        >
          {viewModel.busy ? m.ownership_transfer_working() : m.ownership_transfer_submit()}
        </Button>
      </div>
    </div>
  )
}

function TransferContent({
  viewModel,
  selected,
  setSelected,
  onTransfer,
}: {
  viewModel: OwnershipTransferViewModel
  selected: string
  setSelected: (value: string) => void
  onTransfer: (value: string) => void
}) {
  if (!viewModel.directoryLoaded && viewModel.loading) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {m.ownership_transfer_loading()}
      </p>
    )
  }

  const showEmpty = viewModel.directoryLoaded && viewModel.candidates.length === 0
  const showForm = viewModel.directoryLoaded && viewModel.candidates.length > 0
  return (
    <div className="flex flex-col gap-3">
      {viewModel.error !== null && (
        <Alert variant="destructive">
          <AlertDescription>{viewModel.error}</AlertDescription>
          {!viewModel.directoryLoaded && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void viewModel.refresh()}
            >
              {m.ownership_transfer_retry()}
            </Button>
          )}
        </Alert>
      )}
      {showEmpty && (
        <p className="text-sm text-muted-foreground" data-testid="ownership-transfer-no-candidates">
          {m.ownership_transfer_no_candidates()}
        </p>
      )}
      {showForm && (
        <TransferForm
          viewModel={viewModel}
          selected={selected}
          setSelected={setSelected}
          onTransfer={onTransfer}
        />
      )}
    </div>
  )
}

type TransferDialog =
  { kind: 'closed' } | { kind: 'picking'; selected: string } | { kind: 'proving'; targetId: string }

/** Shows the Owner a one-step transfer to an active Admin. */
export function OwnershipTransferCard() {
  const [dialog, setDialog] = useState<TransferDialog>({ kind: 'closed' })
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const [dialogCompanyId, setDialogCompanyId] = useState(activeCompanyId)
  if (dialogCompanyId !== activeCompanyId) {
    setDialogCompanyId(activeCompanyId)
    setDialog({ kind: 'closed' })
  }

  const { refreshAuth } = useAuth()
  const viewModel = useOwnershipTransfer(activeCompanyId, refreshAuth)
  const available = viewModel.available
  const activeProof = useRef<TransferDialog | null>(null)
  useLayoutEffect(() => {
    activeProof.current = available && dialog.kind === 'proving' ? dialog : null
    return () => {
      activeProof.current = null
    }
  }, [available, dialog])
  const close = () => setDialog({ kind: 'closed' })
  if (!available) return null

  return (
    <section
      data-testid="ownership-transfer-card"
      className="flex flex-wrap items-start justify-between gap-3"
    >
      <div className="flex max-w-2xl flex-col gap-1">
        <h2 className="font-semibold">{m.ownership_transfer_heading()}</h2>
        <p className="text-sm text-muted-foreground">{m.ownership_transfer_intro()}</p>
      </div>
      <Button
        type="button"
        data-testid="ownership-transfer-open"
        onClick={() => {
          setDialog({ kind: 'picking', selected: '' })
          void viewModel.refresh()
        }}
      >
        {m.ownership_transfer_open()}
      </Button>
      {dialog.kind === 'picking' && (
        <FormDialog
          title={m.ownership_transfer_heading()}
          description={m.ownership_transfer_intro()}
          warnOnDirty={false}
          onClose={close}
          footer={
            <Button type="button" variant="outline" size="sm" onClick={close}>
              {m.ownership_transfer_close()}
            </Button>
          }
        >
          <TransferContent
            viewModel={viewModel}
            selected={dialog.selected}
            setSelected={(selected) => setDialog({ kind: 'picking', selected })}
            onTransfer={(targetId) => setDialog({ kind: 'proving', targetId })}
          />
        </FormDialog>
      )}
      {dialog.kind === 'proving' && activeCompanyId && (
        <PasswordConfirmationDialog
          action="transfer-ownership"
          companyId={activeCompanyId}
          intent={{ toUserId: dialog.targetId }}
          onConfirmed={(id) => {
            if (
              activeProof.current !== dialog ||
              useStore.getState().activeCompanyId !== activeCompanyId
            ) {
              return
            }
            activeProof.current = null
            setDialog({ kind: 'picking', selected: dialog.targetId })
            void viewModel.transfer(dialog.targetId, id)
          }}
          onCancel={() => setDialog({ kind: 'picking', selected: dialog.targetId })}
        />
      )}
    </section>
  )
}
