import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[320px] items-center justify-center p-6">
          <div className="max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 text-center shadow-xs">
            <AlertTriangle className="mx-auto h-9 w-9 text-[#D97706]" />
            <h2 className="mt-3 text-base font-semibold text-[#1E293B]">
              Something went wrong
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#2878C8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1D5FA3]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
