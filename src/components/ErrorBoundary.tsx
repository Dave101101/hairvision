import { Component, type ReactNode } from 'react';

/** Last-resort safety net: never leave users on a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('HairVision crashed:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-dvh place-items-center bg-bg p-6 text-text">
        <div className="card max-w-md p-6 text-center">
          <h1 className="text-2xl">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted">This page hit an unexpected error. Reloading usually fixes it.</p>
          <p className="mt-4 rounded-xl bg-surface-2 p-3 font-mono text-xs text-muted">{this.state.error.message}</p>
          <div className="mt-5 flex justify-center gap-2">
            <button onClick={() => location.reload()} className="rounded-2xl bg-text px-5 py-2.5 text-sm font-semibold text-bg">Reload</button>
            <a href="/app" className="rounded-2xl border border-line px-5 py-2.5 text-sm font-semibold">Go to the app</a>
          </div>
        </div>
      </div>
    );
  }
}
