import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * VB-041: React Error Boundary so rendering exceptions never produce a blank white screen
 * and reassure the user that raw documents stayed on-device.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env?.DEV) {
      console.debug('[veilbench:ErrorBoundary]', error, info.componentStack);
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        className="mx-auto my-8 max-w-lg rounded-md border border-[#BE123C]/30 bg-[#FFF1F2] p-5 text-[#141518]"
      >
        <h2 className="text-[15px] font-semibold text-[#BE123C]">
          Something went wrong — your documents never left this device.
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#3B414B]">
          An unexpected display error occurred. Your local vault stays in browser memory only.
        </p>
        <button
          type="button"
          onClick={() => {
            this.setState({ hasError: false });
            this.props.onReset?.();
          }}
          className="mt-3 rounded-md bg-[#0F766E] px-3.5 py-1.5 text-[13px] font-medium text-[#FFFFFF]"
        >
          Reset view
        </button>
      </div>
    );
  }
}
