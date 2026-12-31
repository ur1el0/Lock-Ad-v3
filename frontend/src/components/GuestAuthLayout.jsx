import { useId } from 'react'

export function BrandMark({ light = false, compact = false }) {
    return (
        <div className="flex items-center gap-2.5">
            <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg border ${
                    light
                        ? 'border-[#d97706]/40 bg-[#d97706]/15 text-[#fcd34d]'
                        : 'border-primary/15 bg-primary text-primary-foreground'
                }`}
            >
                <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z" />
                    <path d="M9.5 10.5c1.1-1.4 3.9-1.4 5 0" />
                    <circle cx="12" cy="10" r="1.4" fill="currentColor" stroke="none" />
                </svg>
            </span>
            <span className="leading-none">
                <span
                    className={`block text-[15px] font-bold tracking-[-0.02em] ${
                        light ? 'text-[#f7f5ef]' : 'text-foreground'
                    }`}
                >
                    Lock-Ad
                </span>
                {!compact && (
                    <span
                        className={`mt-1 block text-[10px] font-semibold uppercase tracking-[0.16em] ${
                            light ? 'text-[#b7c8c1]' : 'text-muted-foreground'
                        }`}
                    >
                        Philippine route context
                    </span>
                )}
            </span>
        </div>
    )
}

function TopoRouteMotif() {
    const patternId = useId()
    return (
        <svg
            viewBox="0 0 420 260"
            className="w-full h-auto"
            fill="none"
            role="img"
            aria-label="Stylized walking route detouring around a reported hazard toward a destination"
        >
            <defs>
                <pattern id={patternId} width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" stroke="#f7f5ef" strokeOpacity="0.06" strokeWidth="1" />
                </pattern>
            </defs>
            <rect width="420" height="260" rx="12" fill="#0f2822" stroke="#f7f5ef" strokeOpacity="0.1" />
            <rect width="420" height="260" rx="12" fill={`url(#${patternId})`} />

            {/* Subtle contour rings */}
            <path
                d="M-10 74 C60 40, 120 112, 196 82 C270 54, 330 20, 434 52"
                stroke="#8ea89d"
                strokeOpacity="0.22"
                strokeWidth="1"
            />
            <path
                d="M-10 158 C78 122, 152 198, 232 162 C308 128, 356 144, 434 118"
                stroke="#8ea89d"
                strokeOpacity="0.2"
                strokeWidth="1"
            />
            <path
                d="M42 264 C118 214, 210 226, 286 198 C346 176, 386 184, 430 206"
                stroke="#8ea89d"
                strokeOpacity="0.16"
                strokeWidth="1"
            />

            {/* Reported hazard buffer zone */}
            <circle cx="212" cy="142" r="34" fill="#d97706" fillOpacity="0.14" stroke="#f59e0b" strokeOpacity="0.55" strokeDasharray="4 4" />
            <circle cx="212" cy="142" r="5" fill="#f59e0b" />
            <text x="212" y="191" textAnchor="middle" fill="#fcd34d" fontSize="10" fontFamily="ui-monospace, monospace" letterSpacing="0.06em">
                100M CAUTION ZONE
            </text>

            {/* Cautious rerouted corridor */}
            <path
                d="M58 192 C102 184, 122 140, 156 102 C188 66, 250 74, 286 98 C318 118, 340 84, 366 64"
                stroke="#f7f5ef"
                strokeOpacity="0.92"
                strokeWidth="2.6"
                strokeLinecap="round"
            />
            {/* Direct baseline (dashed) */}
            <path
                d="M58 192 L366 64"
                stroke="#94a3b8"
                strokeOpacity="0.3"
                strokeWidth="1.25"
                strokeDasharray="5 5"
            />

            {/* Safety signal nodes */}
            <circle cx="152" cy="106" r="4" fill="#34d399" stroke="#0f2822" strokeWidth="2" />
            <circle cx="272" cy="88" r="4" fill="#34d399" stroke="#0f2822" strokeWidth="2" />

            {/* Origin */}
            <circle cx="58" cy="192" r="7" fill="#0f2822" stroke="#6ee7b7" strokeWidth="2.5" />
            <text x="58" y="216" textAnchor="middle" fill="#d1fae5" fontSize="10" fontFamily="ui-monospace, monospace">
                ORIGIN
            </text>

            {/* Destination */}
            <circle cx="366" cy="64" r="7" fill="#d97706" stroke="#f7f5ef" strokeWidth="2.5" />
            <text x="366" y="47" textAnchor="middle" fill="#fef3c7" fontSize="10" fontFamily="ui-monospace, monospace">
                DEST
            </text>

            {/* Coordinate strip */}
            <text x="16" y="242" fill="#9fb2aa" fontSize="9.5" fontFamily="ui-monospace, monospace" letterSpacing="0.08em">
                13.9414° N  ·  121.6236° E  ·  LUCENA REF.
            </text>
        </svg>
    )
}

export function LoadingScreen({ label = 'Loading Lock-Ad…' }) {
    return (
        <div
            role="status"
            aria-live="polite"
            className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-6 text-foreground"
        >
            <BrandMark />
            <div className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
                <span
                    className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary"
                    aria-hidden="true"
                />
                <span>{label}</span>
            </div>
        </div>
    )
}

export function GuestAuthLayout({ children }) {
    return (
        <main className="min-h-svh bg-background text-foreground">
            <div className="flex min-h-svh flex-col lg:grid lg:grid-cols-[minmax(24rem,1.02fr)_minmax(0,0.98fr)]">
                {/* Mobile compact cartographic masthead */}
                <div className="relative overflow-hidden border-b border-primary/20 bg-primary px-5 py-4 text-primary-foreground lg:hidden">
                    <svg
                        aria-hidden="true"
                        viewBox="0 0 400 80"
                        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
                        preserveAspectRatio="none"
                        fill="none"
                    >
                        <path d="M-20 58 C80 20, 170 84, 280 34 C330 14, 370 28, 420 20" stroke="#fcd34d" strokeWidth="1.2" />
                        <path d="M-10 30 C95 68, 220 4, 330 56 C375 74, 405 60, 420 50" stroke="#a7f3d0" strokeWidth="0.9" strokeDasharray="4 4" />
                    </svg>
                    <div className="relative z-10 flex items-center justify-between gap-3">
                        <BrandMark light compact />
                        <span className="font-mono text-[10px] tracking-[0.12em] text-[#b7c8c1]">
                            13.94° N · 121.62° E
                        </span>
                    </div>
                </div>

                {/* Desktop cartographic editorial canvas */}
                <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary px-10 py-10 text-primary-foreground lg:flex xl:px-14 xl:py-12">
                    <div className="relative z-10">
                        <BrandMark light />
                    </div>

                    <div className="relative z-10 my-10 max-w-lg space-y-6">
                        <div className="space-y-3">
                            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#fcd34d]">
                                Cautious walking advisory
                            </p>
                            <h2
                                className="m-0 text-4xl font-semibold leading-[1.12] tracking-[-0.02em] text-[#f7f5ef] xl:text-[2.65rem]"
                                style={{ fontFamily: 'var(--font-display)' }}
                            >
                                Know the block before you take the turn.
                            </h2>
                            <p className="m-0 max-w-md text-[15px] leading-6 text-[#c7d5cf]">
                                Compare walking corridors alongside moderator-approved hazard reports, streetlights, CCTV, and emergency hubs across Philippine roads.
                            </p>
                        </div>

                        <TopoRouteMotif />

                        <dl className="grid grid-cols-3 gap-4 border-t border-white/12 pt-5 text-xs">
                            <div>
                                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9fb2aa]">Buffer</dt>
                                <dd className="mt-1 font-mono text-sm font-semibold text-[#f7f5ef]">100 m</dd>
                            </div>
                            <div>
                                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9fb2aa]">Review</dt>
                                <dd className="mt-1 text-sm font-semibold text-[#f7f5ef]">Moderated</dd>
                            </div>
                            <div>
                                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9fb2aa]">Bias</dt>
                                <dd className="mt-1 font-mono text-sm font-semibold text-[#f7f5ef]">PH / OSM</dd>
                            </div>
                        </dl>
                    </div>

                    <p className="relative z-10 m-0 max-w-md text-xs leading-5 text-[#9fb2aa]">
                        Community coverage varies by barangay. Route advisories support cautious planning and do not guarantee safety or replace emergency dispatch.
                    </p>
                </aside>

                {/* Form surface — warm paper, crisp border rule, zero SaaS glass box */}
                <section
                    aria-label="Account access"
                    className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8 lg:min-h-svh lg:px-12"
                >
                    <div className="lockad-slide-up w-full max-w-[26rem]">
                        <div className="border-t-2 border-primary bg-card px-6 py-7 ring-1 ring-border sm:px-8 sm:py-8">
                            {children}
                        </div>
                        <p className="mt-4 text-center text-xs leading-5 text-muted-foreground lg:hidden">
                            Coverage varies by barangay. Advisories support planning and cannot guarantee safety.
                        </p>
                    </div>
                </section>
            </div>
        </main>
    )
}
