import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Resilient React Error Boundary preventing unhandled data or render errors
 * from crashing the entire workspace view.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('AeroExplorer ErrorBoundary:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="mx-auto max-w-2xl px-6 py-16">
          <div className="rounded-lg border border-rose-200 bg-white p-6 space-y-2">
            <h2 className="text-base font-semibold text-rose-800">Unable to display aerodynamic bundle</h2>
            <p className="text-sm text-slate-600 font-mono">{this.state.message}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
