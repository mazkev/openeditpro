import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  fallbackHint?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error ? error.message : 'Terjadi kesalahan tak terduga pada tampilan.';
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full min-h-[240px] flex items-center justify-center bg-[#0d0e12] text-gray-200 p-6">
          <div className="max-w-md w-full bg-[#171822] border border-red-500/30 rounded-2xl p-6 text-center space-y-3 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-sm font-bold text-gray-100">
              {this.props.title || 'Terjadi Kesalahan Tampilan'}
            </h2>
            <p className="text-xs text-gray-400 leading-relaxed">
              {this.props.fallbackHint ||
                'Sebagian komponen mengalami error. Anda bisa mencoba memulihkan tampilan ini tanpa memuat ulang seluruh halaman.'}
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-red-300/90 bg-[#11121a] border border-[#26283a] rounded-lg px-3 py-2 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2 bg-teal-500 hover:bg-teal-400 text-black text-xs font-bold rounded-xl flex items-center space-x-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Coba Lagi</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[#232536] hover:bg-[#2d3045] text-gray-200 text-xs font-semibold rounded-xl transition-colors"
              >
                Muat Ulang Halaman
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
