import { render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router'
import { PermissionContext } from '@/auth/permissionContext'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany } from '@/test/fixtures'
import { permissionValue } from '@/test/permissionGrants'
import { SettingsDataSection } from './SettingsDataSection'

vi.mock('@/data/planning/planningTransport', async () => {
  const actual = await vi.importActual<typeof import('@/test/createTestPlanningTransport')>(
    '@/test/createTestPlanningTransport'
  )
  return { createPlanningTransport: actual.createTestPlanningTransport }
})

beforeEach(() => resetStoreWithCompany())

it.each([
  { answer: true, offered: true },
  { answer: false, offered: false },
  { answer: null, offered: false },
])(
  'offers example data for an empty view only when the server allows it ($answer)',
  ({ answer, offered }) => {
    useStore.setState((state) => ({
      planning: { ...state.planning, exampleDataAvailable: answer },
    }))
    render(
      <MemoryRouter>
        <PermissionContext.Provider value={permissionValue('owner')}>
          <SettingsDataSection />
        </PermissionContext.Provider>
      </MemoryRouter>
    )
    expect(screen.queryAllByTestId('add-example-data')).toHaveLength(offered ? 1 : 0)
  }
)
