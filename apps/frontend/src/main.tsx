import { RestorationCleanupDialog } from './components/common/RestorationCleanupDialog'
import { StrictMode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { flushSync } from 'react-dom'
import 'driver.js/dist/driver.css'
import './index.css'
import { router } from './router'
import { QueryCacheLifecycle } from './api/QueryCacheLifecycle'
import { queryClient } from './api/queryClient'
import { AuthProvider } from './auth/AuthProvider'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { useStore } from './store/useStore'
import { PlanningRefreshLifecycle } from './store/planningRefresh'
import { APP_NAME } from '@capacitylens/shared/brand'
import { applyThemeToDom, watchSystemTheme } from './lib/theme'

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error(`${APP_NAME} mount node #root not found in index.html`)

applyThemeToDom(useStore.getState().theme)
const detachTheme = watchSystemTheme(() => useStore.getState().theme)

let dataStarted = false
function startData(): void {
  if (dataStarted) return
  dataStarted = true
  useStore.getState().setHydrated(true)
}

const reactRoot = createRoot(rootEl)
reactRoot.render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <PlanningRefreshLifecycle />
        <AuthProvider onCompanyAccessReady={startData}>
          <QueryCacheLifecycle />
          <RouterProvider
            router={router}
            flushSync={(callback) => {
              flushSync(callback)
            }}
          />
          <RestorationCleanupDialog />
        </AuthProvider>
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>
)

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    detachTheme()
    reactRoot.unmount()
  })
}
