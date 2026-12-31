import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { LoadingScreen } from './GuestAuthLayout'

export function GuestOnlyRoute({ children }) {
    const { isLoading, isAuthenticated } = useAuth()

    if (isLoading) {
        return <LoadingScreen label="Opening Lock-Ad…" />
    }

    if (isAuthenticated) {
        return <Navigate to="/" replace />
    }

    return children
}
