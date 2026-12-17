/*
 * If a page crashes while drawing, show a short message with a Reload button instead of a blank
 * white screen. Nothing saved is lost: saves go to the server before the page shows them.
 */
import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error('Page crashed', error);
  }

  override render() {
    if (!this.state.failed) {
      return this.props.children;
    }
    return (
      <div role="alert" className="mx-auto mt-24 max-w-md rounded-lg border bg-white p-6 shadow-sm">
        <h2 className="mb-2 text-lg font-semibold">Something went wrong on this page</h2>
        <p className="mb-4 text-sm">
          Your saved work is safe. Reload the page to continue. If it happens again, tell HR what you clicked.
        </p>
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}
