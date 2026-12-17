import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RequireAuth } from './components/RequireAuth'
import { GuestOnlyRoute } from './components/GuestOnlyRoute'
import { BottomNav } from './components/BottomNav'
import { RouteProvider } from './context/RouteContext'
import { useAuth } from './hooks/useAuth'

const HomePage = lazy(() =>
  import('./pages/HomePage').then(module => ({ default: module.HomePage })),
)
const RoutePlannerPage = lazy(() =>
  import('./pages/RoutePlanner').then(module => ({ default: module.RoutePlannerPage })),
)
const EmergencyContactsPage = lazy(() =>
  import('./pages/EmergencyContactsPage').then(module => ({ default: module.EmergencyContactsPage })),
)
const ModeratorDashboard = lazy(() =>
  import('./pages/ModeratorDashboard').then(module => ({ default: module.ModeratorDashboard })),
)

function PageFallback() {
  return (
    <div role="status" className="min-h-dvh flex items-center justify-center bg-background text-sm text-muted-foreground">
      Loading page…
    </div>
  )
}

function AuthLayout({ children }) {
  return (
    <RequireAuth>
      <div className="relative h-dvh w-full overflow-hidden bg-background">
        <div className="h-full w-full overflow-y-auto">
          <Suspense fallback={<PageFallback />}>
            {children}
          </Suspense>
        </div>
        <BottomNav />
      </div>
    </RequireAuth>
  )
}

function RequireStaff({ children }) {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return <p role="status">Loading account...</p>
  }

  if (!user?.is_staff) {
    return <Navigate to="/" replace />
  }

  return children
}

function App() {
  const { user } = useAuth()

  return (
    <RouteProvider key={user?.id ?? 'guest'}>
      <Routes>
        {/* --- Authenticated App Flow --- */}
        <Route path="/" element={<AuthLayout><HomePage /></AuthLayout>} />
        <Route path="/route" element={<AuthLayout><RoutePlannerPage /></AuthLayout>} />
        <Route path="/contacts" element={<AuthLayout><EmergencyContactsPage /></AuthLayout>} />
        <Route path="/moderator" element={<AuthLayout><RequireStaff><ModeratorDashboard /></RequireStaff></AuthLayout>} />

        {/* --- Public / Guest Flow --- */}
        <Route path="/login" element={<GuestOnlyRoute><LoginPage /></GuestOnlyRoute>} />
        <Route path="/register" element={<GuestOnlyRoute><RegisterPage /></GuestOnlyRoute>} />

        {/* --- Fallback --- */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </RouteProvider>
  )
}

export default App
