import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AppLayout } from './components/layout/AppLayout'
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
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-muted-foreground">Loading...</span>
      </div>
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
      <Toaster
        position="top-right"
        richColors
        closeButton
        theme="dark"
        toastOptions={{
          style: {
            background: 'hsl(0 0% 4%)',
            border: '1px solid hsl(0 0% 14%)',
          },
        }}
      />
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
              {/* Redirect root to /servers */}
              <Route path="/" element={<Navigate to="/servers" replace />} />

              {/* App layout with sidebar */}
              <Route element={<AppLayout />}>
                <Route path="/servers" element={<ServersPage />} />
                <Route path="/servers/:id" element={<ServerDetailPage />} />
                <Route path="/servers/:id/console" element={<ServerDetailPage />} />
                <Route path="/servers/:id/backups" element={<ServerDetailPage />} />
                <Route path="/servers/:id/files" element={<ServerDetailPage />} />
              </Route>

              {/* Create server (full page, no sidebar) */}
              <Route path="/servers/new" element={<CreateServerPage />} />

              {/* 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </>
          )}
        </Routes>
      </Suspense>
    </>
  )
}

export default App
