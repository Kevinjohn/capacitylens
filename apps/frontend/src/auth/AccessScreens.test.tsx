import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AccessScreen } from './AccessScreens'
import type { AdmissionSummary } from './authStatus'

function renderAdmission(approvalStatus: AdmissionSummary['approvalStatus']) {
  render(
    <AccessScreen
      gate="admission"
      user={null}
      admission={{
        approvalStatus,
        requested: true,
        invitationMissing: false,
        domainRefused: false,
      }}
      onSignOut={() => undefined}
      onRefresh={async () => undefined}
    />
  )
}

describe('AccessScreen admission refusals', () => {
  it('tells a declined person their request was declined', () => {
    renderAdmission('rejected')
    expect(
      screen.getByText(
        'Your request to join this company was declined. Ask an Owner or Admin if you think this is a mistake.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByText(/is paused/)).not.toBeInTheDocument()
  })

  it('tells a person whose approval was withdrawn that their access is paused', () => {
    renderAdmission('revoked')
    expect(
      screen.getByText(
        'Your access to this company is paused. Ask an Owner or Admin to approve it again.'
      )
    ).toBeInTheDocument()
    expect(screen.queryByText(/was declined/)).not.toBeInTheDocument()
  })
})
