import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { AlertCircle, Check, Eye, EyeOff } from 'lucide-react'
import { APIError } from '../api/client'
import { useAuth } from '../hooks/useAuth'
import { GuestAuthLayout } from '../components/GuestAuthLayout'

function getPasswordStrength(password) {
    if (!password) return { score: 0, label: '' }
    let score = 0
    if (password.length >= 8) score += 1
    if (password.length >= 12) score += 1
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1
    if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1
    if (score <= 1) return { score: 1, label: 'Weak' }
    if (score === 2) return { score: 2, label: 'Fair' }
    if (score === 3) return { score: 3, label: 'Good' }
    return { score: 4, label: 'Strong' }
}

export function RegisterPage() {
    const [formData, setFormData] = useState({
        username: '',
        email: '',
        password: '',
        password_confirm: '',
    })
    const [showPassword, setShowPassword] = useState(false)
    const [showConfirm, setShowConfirm] = useState(false)
    const [errorMessage, setErrorMessage] = useState('')
    const [fieldErrors, setFieldErrors] = useState({})
    const [isSubmitting, setIsSubmitting] = useState(false)

    const { register } = useAuth()
    const navigate = useNavigate()

    const strength = getPasswordStrength(formData.password)
    const confirmMatches =
        formData.password_confirm.length > 0 &&
        formData.password === formData.password_confirm
    const confirmMismatch =
        formData.password_confirm.length > 0 &&
        formData.password !== formData.password_confirm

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
        setErrorMessage('')
        setFieldErrors({})

        if (formData.password !== formData.password_confirm) {
            setFieldErrors({ password_confirm: ['Passwords do not match.'] })
            return
        }

        setIsSubmitting(true)
        try {
            await register(formData)
            navigate('/login', {
                replace: true,
                state: { successMessage: 'Account created. Sign in with your new credentials.' },
            })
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

    const inputClass = (name, hasRightBtn = false) =>
        `w-full rounded-md border bg-background py-2.5 pl-3.5 ${
            hasRightBtn ? 'pr-11' : 'pr-3.5'
        } text-sm text-foreground placeholder:text-muted-foreground/70 transition focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/25 disabled:opacity-60 ${
            fieldErrors[name] ? 'border-destructive' : 'border-input focus:border-primary'
        }`

    return (
        <GuestAuthLayout>
            <header className="mb-6">
                <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
                    New resident
                </p>
                <h1
                    className="mb-0 mt-1.5 text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-foreground"
                    style={{ fontFamily: 'var(--font-display)' }}
                >
                    Create your account
                </h1>
                <p className="mb-0 mt-1.5 text-sm leading-5 text-muted-foreground">
                    Save frequent routes, keep up to three emergency contacts, and report local hazards.
                </p>
            </header>

            <form onSubmit={handleSubmit} className="space-y-4">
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
                    <label htmlFor="reg-username" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-foreground">
                        Username
                    </label>
                    <input
                        id="reg-username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        value={formData.username}
                        onChange={handleChange}
                        required
                        disabled={isSubmitting}
                        aria-invalid={Boolean(fieldErrors.username)}
                        aria-describedby={fieldErrors.username ? 'reg-username-error' : undefined}
                        className={inputClass('username')}
                        placeholder="Choose a username"
                    />
                    {fieldErrors.username && (
                        <p id="reg-username-error" className="mb-0 mt-1 text-xs font-medium text-destructive">
                            {fieldErrors.username[0]}
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="reg-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-foreground">
                        Email
                    </label>
                    <input
                        id="reg-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={formData.email}
                        onChange={handleChange}
                        required
                        disabled={isSubmitting}
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email ? 'reg-email-error' : undefined}
                        className={inputClass('email')}
                        placeholder="name@example.com"
                    />
                    {fieldErrors.email && (
                        <p id="reg-email-error" className="mb-0 mt-1 text-xs font-medium text-destructive">
                            {fieldErrors.email[0]}
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="reg-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-foreground">
                        Password
                    </label>
                    <div className="relative">
                        <input
                            id="reg-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            disabled={isSubmitting}
                            aria-invalid={Boolean(fieldErrors.password)}
                            aria-describedby="reg-password-hint"
                            className={inputClass('password', true)}
                            placeholder="At least 8 characters"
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
                    {formData.password ? (
                        <div id="reg-password-hint" className="mt-2 space-y-1">
                            <div className="flex gap-1" aria-hidden="true">
                                {[1, 2, 3, 4].map((level) => (
                                    <span
                                        key={level}
                                        className={`h-1 flex-1 rounded-sm transition-colors ${
                                            strength.score >= level
                                                ? strength.score <= 1
                                                    ? 'bg-destructive'
                                                    : strength.score === 2
                                                      ? 'bg-accent'
                                                      : 'bg-emerald-700'
                                                : 'bg-border'
                                        }`}
                                    />
                                ))}
                            </div>
                            <p className="m-0 text-xs text-muted-foreground">
                                Strength: <strong className="text-foreground">{strength.label}</strong>
                                {formData.password.length < 8 ? ' — use 8+ characters' : ''}
                            </p>
                        </div>
                    ) : (
                        <p id="reg-password-hint" className="mb-0 mt-1 text-xs text-muted-foreground">
                            Use at least 8 characters; avoid common words.
                        </p>
                    )}
                    {fieldErrors.password && (
                        <p className="mb-0 mt-1 text-xs font-medium text-destructive">
                            {fieldErrors.password[0]}
                        </p>
                    )}
                </div>

                <div>
                    <label htmlFor="reg-password-confirm" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.08em] text-foreground">
                        Confirm password
                    </label>
                    <div className="relative">
                        <input
                            id="reg-password-confirm"
                            name="password_confirm"
                            type={showConfirm ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={formData.password_confirm}
                            onChange={handleChange}
                            required
                            disabled={isSubmitting}
                            aria-invalid={Boolean(fieldErrors.password_confirm) || confirmMismatch}
                            className={inputClass('password_confirm', true)}
                            placeholder="Re-enter your password"
                        />
                        <button
                            type="button"
                            onClick={() => setShowConfirm((visible) => !visible)}
                            aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                            aria-pressed={showConfirm}
                            className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                            {showConfirm ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                        </button>
                    </div>
                    {fieldErrors.password_confirm ? (
                        <p className="mb-0 mt-1 text-xs font-medium text-destructive">
                            {fieldErrors.password_confirm[0]}
                        </p>
                    ) : confirmMatches ? (
                        <p className="mb-0 mt-1 flex items-center gap-1 text-xs font-medium text-emerald-800">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" /> Passwords match
                        </p>
                    ) : confirmMismatch ? (
                        <p className="mb-0 mt-1 text-xs font-medium text-destructive">
                            Passwords do not match yet.
                        </p>
                    ) : null}
                </div>

                <button
                    type="submit"
                    disabled={isSubmitting}
                    aria-busy={isSubmitting}
                    className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-[#1f473e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:opacity-60"
                >
                    {isSubmitting ? (
                        <>
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" aria-hidden="true" />
                            Creating account…
                        </>
                    ) : (
                        'Create account'
                    )}
                </button>
            </form>

            <p className="mb-0 mt-6 border-t border-border pt-4 text-center text-sm text-muted-foreground">
                Already registered?{' '}
                <Link
                    to="/login"
                    className="font-semibold text-primary underline decoration-primary/40 underline-offset-4 transition hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                    Sign in
                </Link>
            </p>
        </GuestAuthLayout>
    )
}
