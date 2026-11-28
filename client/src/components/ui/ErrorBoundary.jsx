import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Uncaught UI error:', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#060913] px-4 py-10 text-slate-100">
          <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-slate-900/90 p-6 shadow-2xl backdrop-blur-xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/35">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">
                  Ha ocurrido un error inesperado
                </h2>
                <p className="text-xs text-slate-400">
                  La interfaz encontró un problema al renderizar esta vista.
                </p>
              </div>
            </div>

            {this.state.error?.message && (
              <div className="mb-5 rounded-xl border border-slate-800 bg-[#080c14] px-3.5 py-2.5 font-mono text-[11px] text-rose-300/90 break-words">
                {this.state.error.message}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition-colors hover:bg-indigo-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reintentar vista
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
