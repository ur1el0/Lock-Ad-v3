import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { LoadingScreen } from './GuestAuthLayout'

export function RequireAuth({ children }) {
    const { isAuthenticated, isLoading } = useAuth()

    if (isLoading) {
        return <LoadingScreen label="Checking session…" />
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />
    }

    return children
}
