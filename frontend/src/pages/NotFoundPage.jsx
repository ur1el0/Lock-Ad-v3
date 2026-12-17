import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <main className="min-h-dvh bg-background text-foreground flex items-center justify-center p-6">
      <title>Page Not Found | Lock-Ad</title>
      <meta name="robots" content="noindex" />
      <div className="max-w-md w-full bg-card border border-border rounded-2xl p-6 shadow-sm text-center space-y-4">
        <h1 className="text-xl font-bold text-foreground m-0">Page not found</h1>
        <p className="text-sm text-muted-foreground m-0">
          The page you requested does not exist or may have moved.
        </p>
        <Link
          to="/"
          className="inline-flex items-center justify-center px-4 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded-xl hover:bg-primary/90 transition-colors"
        >
          Return to Lock-Ad
        </Link>
      </div>
    </main>
  )
}
