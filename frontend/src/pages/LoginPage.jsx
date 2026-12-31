import { useState } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { APIError } from '../api/client'
import { useAuth } from '../hooks/useAuth'
import { GuestAuthLayout } from '../components/GuestAuthLayout'

export function LoginPage() {
    const location = useLocation()
    const [formData, setFormData] = useState({
        username: '',
        password: '',
    })
    const [showPassword, setShowPassword] = useState(false)
    const [errorMessage, setErrorMessage] = useState('')
    const [fieldErrors, setFieldErrors] = useState({})
    const [dismissedBanner, setDismissedBanner] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)

    const successMessage = !dismissedBanner ? location.state?.successMessage : ''
    const { login } = useAuth()
    const navigate = useNavigate()

    function handleChange(event) {
        const { name, value } = event.target
        setFormData((current) => ({ ...current, [name]: value }))
        setErrorMessage('')
        setFieldErrors((current) => {
            if (!current[name]) return current
            const next = { ...current }
            delete next[name]
            return next
        })
    }

    async function handleSubmit(event) {
        event.preventDefault()
        setDismissedBanner(true)
        setErrorMessage('')
        setFieldErrors({})
        setIsSubmitting(true)

        try {
            await login(formData)
            navigate('/', { replace: true })
        } catch (error) {
            if (error instanceof APIError) {
                setErrorMessage(error.message)
                setFieldErrors(error.fieldErrors || {})
            } else {
                setErrorMessage('Could not reach Lock-Ad. Check your connection and try again.')
            }
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <GuestAuthLayout>
            <header className="mb-6">
                <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
                    Sign in
                </p>
                <h1
                    className="mb-0 mt-1.5 text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground"
                    style={{ fontFamily: 'var(--font-display)' }}
                >
                    Open your safety map
                </h1>
                <p className="mb-0 mt-1.5 text-sm leading-5 text-muted-foreground">
                    Access saved walking corridors, approved hazards, and emergency contacts.
                </p>
            </header>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate={false}>
                {successMessage && (
                    <div
                        className="lockad-slide-down flex items-start gap-2.5 border border-emerald-700/30 bg-emerald-50 px-3.5 py-2.5 text-emerald-900"
                        role="status"
                        aria-live="polite"
                    >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                        <p className="m-0 text-sm font-medium leading-5">{successMessage}</p>
                    </div>
                )}

                {errorMessage && (
                    <div
                        className="lockad-slide-down flex items-start gap-2.5 border border-destructive/30 bg-red-50 px-3.5 py-2.5 text-destructive"
                        role="alert"
                        aria-live="polite"
                    >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <p className="m-0 text-sm font-medium leading-5">{errorMessage}</p>
                    </div>
                )}

                <div>
                    <label htmlFor="login-username" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-foreground">
                        Username
                    </label>
                    <input
                        id="login-username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        value={formData.username}
                        onChange={handleChange}
                        required
                        disabled={isSubmitting}
                        aria-invalid={Boolean(fieldErrors.username)}
                        aria-describedby={fieldErrors.username ? 'login-username-error' : undefined}
                        className={`w-full rounded-md border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/25 disabled:opacity-60 ${
                            fieldErrors.username ? 'border-destructive' : 'border-input focus:border-primary'
                        }`}
                        placeholder="e.g. juan.delacruz"
                    />
                    {fieldErrors.username && (
                        <p id="login-username-error" className="mb-0 mt-1 text-xs font-medium text-destructive">
                            {fieldErrors.username[0]}
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-foreground">
                        Password
                    </label>
                    <div className="relative">
                        <input
                            id="login-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            disabled={isSubmitting}
                            aria-invalid={Boolean(fieldErrors.password)}
                            aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                            className={`w-full rounded-md border bg-background py-2.5 pl-3.5 pr-11 text-sm text-foreground placeholder:text-muted-foreground/70 transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/25 disabled:opacity-60 ${
                                fieldErrors.password ? 'border-destructive' : 'border-input focus:border-primary'
                            }`}
                            placeholder="Enter your password"
                        />
                        <button
                            type="button"
                            onClick={() => setShowPassword((visible) => !visible)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            aria-pressed={showPassword}
                            className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                            {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                        </button>
                    </div>
                    {fieldErrors.password && (
                        <p id="login-password-error" className="mb-0 mt-1 text-xs font-medium text-destructive">
                            {fieldErrors.password[0]}
                        </p>
                    )}
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className="group mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-[#1f473e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
                >
                    {isSubmitting ? (
                        <>
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" aria-hidden="true" />
                            Signing in…
                        </>
                    ) : (
                        <>
                            Sign in
                            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </>
                    )}
                </button>
            </form>

            <p className="mb-0 mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
                No account yet?{' '}
                <Link
                    to="/register"
                    className="font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                    Create resident account
                </Link>
            </p>
        </GuestAuthLayout>
    )
}
