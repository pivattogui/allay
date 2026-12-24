import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AppShell } from './components/layout/AppShell'
import { useAuthStore } from './stores'

// Route-level code splitting: each page (and the heavy editors/charts it
// pulls in) loads on first visit instead of shipping in one bundle.
const CreateServerPage = lazy(() => import('./pages/CreateServerPage').then((m) => ({ default: m.CreateServerPage })))
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))
const ServerDetailPage = lazy(() => import('./pages/ServerDetailPage').then((m) => ({ default: m.ServerDetailPage })))
const ServersPage = lazy(() => import('./pages/ServersPage').then((m) => ({ default: m.ServersPage })))
const SetupPage = lazy(() => import('./pages/SetupPage').then((m) => ({ default: m.SetupPage })))

function PageSpinner() {
  return (
    <div role="status" className="flex h-full min-h-dvh items-center justify-center bg-bg md:min-h-0">
      <span className="size-5 animate-spin rounded-full border-2 border-border-strong border-t-text" />
      <span className="sr-only">Loading</span>
    </div>
  )
}

function App() {
  const { isAuthenticated, setupRequired, checkAuth } = useAuthStore()

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  if (isAuthenticated === null || setupRequired === null) {
    return <PageSpinner />
  }

  return (
    <>
      <Toaster position="top-right" richColors closeButton theme="dark" />
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          {setupRequired ? (
            <>
              <Route path="/setup" element={<SetupPage />} />
              <Route path="*" element={<Navigate to="/setup" replace />} />
            </>
          ) : !isAuthenticated ? (
            <>
              <Route path="/login" element={<LoginPage />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </>
          ) : (
            <>
              <Route path="/" element={<Navigate to="/servers" replace />} />

              <Route element={<AppShell />}>
                <Route path="/servers" element={<ServersPage />} />
                <Route path="/servers/new" element={<CreateServerPage />} />
                <Route path="/servers/:id" element={<ServerDetailPage />} />
                <Route path="/servers/:id/console" element={<ServerDetailPage />} />
                <Route path="/servers/:id/plugins" element={<ServerDetailPage />} />
                <Route path="/servers/:id/backups" element={<ServerDetailPage />} />
                <Route path="/servers/:id/files" element={<ServerDetailPage />} />
                <Route path="/servers/:id/settings" element={<ServerDetailPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </>
          )}
        </Routes>
      </Suspense>
    </>
  )
}

export default App
