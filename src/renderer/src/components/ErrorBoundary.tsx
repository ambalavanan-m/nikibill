import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected UI error occurred.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[NikiBill UI ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="card"
          style={{
            margin: '32px auto',
            maxWidth: 560,
            display: 'flex',
            flexDirection: 'column',
            gap: 12
          }}
        >
          <h2 style={{ margin: 0, color: 'var(--ax-danger)' }}>NikiBill View Recovery</h2>
          <p style={{ margin: 0, color: 'var(--ax-text-muted)' }}>
            A rendering error was caught safely to prevent a blank screen.
          </p>
          <pre
            style={{
              margin: 0,
              padding: 10,
              borderRadius: 8,
              background: 'var(--ax-surface-2)',
              whiteSpace: 'pre-wrap',
              fontSize: 12
            }}
          >
            {this.state.errorMessage}
          </pre>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
                this.props.onReset?.();
              }}
            >
              Recover to Home
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => window.location.reload()}
            >
              Reload NikiBill
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
