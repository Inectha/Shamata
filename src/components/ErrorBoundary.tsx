import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-sh-subtle p-6 text-center text-sh-primary">
        <div className="max-w-md rounded-xl border border-sh-border-strong bg-sh-panel p-6 shadow-2xl">
          <h1 className="font-display text-xl font-semibold text-sh-primary">
            Shamata Studio Recovery
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#A39C92]">
            Er is een onverwachte fout opgetreden in de interface. Je opgeslagen databases,
            engine-instellingen en repertoire blijven veilig bewaard op schijf.
          </p>
          <pre className="mt-3 max-h-28 overflow-auto rounded border border-sh-border-subtle bg-sh-app p-2.5 text-left font-mono text-[11px] text-[#F09A94]">
            {this.state.errorMessage}
          </pre>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 rounded-md bg-[#C99A5B] px-4 py-2 text-xs font-semibold text-[#161514] transition hover:bg-[#D7AA6B]"
          >
            Herlaad Shamata Studio / Reload
          </button>
        </div>
      </div>
    );
  }
}
