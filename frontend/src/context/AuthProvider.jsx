import { useEffect, useRef, useState } from 'react'
import {
    getCurrentUser,
    loginUser,
    logoutUser,
    registerUser,
} from '../api/auth'

import { APIError } from '../api/client'
import { AuthContext } from './AuthContext'

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null)
    const [isLoading, setIsLoading] = useState(true)
    const authEpochRef = useRef(0)

    useEffect(() => {
        let active = true
        const requestEpoch = ++authEpochRef.current

        async function loadCurrentUser() {
            try {
                const currentUser = await getCurrentUser()
                if (active && authEpochRef.current === requestEpoch) {
                    setUser(currentUser)
                }
            } catch (error) {
                const isUnauthenticated =
                    error instanceof APIError &&
                    (error.status === 401 || error.status === 403)

                if (!isUnauthenticated) {
                    console.error('Could not check the current session.', error)
                }
                if (active && authEpochRef.current === requestEpoch) {
                    setUser(null)
                }
            } finally {
                if (active && authEpochRef.current === requestEpoch) {
                    setIsLoading(false)
                }
            }
        }
        loadCurrentUser()

        return () => {
            active = false
        }
    }, [])

    async function login(credentials) {
        const requestEpoch = ++authEpochRef.current
        const authenticatedUser = await loginUser(credentials)
        if (authEpochRef.current === requestEpoch) {
            setUser(authenticatedUser)
            setIsLoading(false)
        }
        return authenticatedUser
    }

    async function register(userData) {
        return registerUser(userData)
    }

    async function logout() {
        const requestEpoch = ++authEpochRef.current
        await logoutUser()
        if (authEpochRef.current === requestEpoch) {
            setUser(null)
            setIsLoading(false)
        }
    }

    const value = {
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
    }
    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}