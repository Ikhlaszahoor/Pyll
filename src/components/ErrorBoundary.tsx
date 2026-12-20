import React from 'react';
import { RotateCcw } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || 'Unexpected display error.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('PUL UI ErrorBoundary caught:', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-screen flex items-center justify-center bg-[#F5F4FA] text-[#14141F] px-6">
          <div className="max-w-sm w-full bg-white border border-slate-200/80 rounded-2xl p-6 text-center shadow-[0_12px_36px_rgba(20,20,31,0.06)] space-y-4">
            <h1 className="font-display text-xl font-semibold">PUL</h1>
            <p className="text-sm text-[#5A5670] leading-relaxed">
              Something interrupted the screen while loading. Tap below to restart cleanly.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="h-10 px-5 rounded-full bg-[#14141F] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#232336] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
