import { Component } from 'react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    console.error('Unhandled UI error:', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-dvh bg-background text-foreground flex items-center justify-center p-6">
          <div role="alert" className="max-w-md w-full bg-card border border-border rounded-2xl p-6 shadow-sm text-center space-y-4">
            <h1 className="text-xl font-bold text-foreground m-0">Something went wrong</h1>
            <p className="text-sm text-muted-foreground m-0">
              Lock-Ad hit an unexpected display error. Reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded-xl hover:bg-primary/90 transition-colors"
            >
              Reload page
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}
