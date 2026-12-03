import type { ReactNode } from 'react'
import { CompanyAccessRecovery } from './company/CompanyAccessRecovery'
import { RotateHint } from './RotateHint'
import { PageLoadingState } from './common/LoadingState'

interface AppEntryGateProps {
  hydrated: boolean
  hasActiveCompany: boolean
  ambiguousCompanyDirectory: boolean
  allowWithoutActiveCompany: boolean
  children: ReactNode
}

/** Expresses the mutually-exclusive app entry sequence in one ordered gate. */
export function AppEntryGate({
  hydrated,
  hasActiveCompany,
  ambiguousCompanyDirectory,
  allowWithoutActiveCompany,
  children,
}: AppEntryGateProps) {
  if (!hydrated) return <PageLoadingState />

  if (ambiguousCompanyDirectory || (!hasActiveCompany && !allowWithoutActiveCompany)) {
    return (
      <>
        <CompanyAccessRecovery />
        <RotateHint />
      </>
    )
  }

  return children
}
