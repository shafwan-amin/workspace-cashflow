import { Component, ErrorInfo, ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';

interface ErrorBoundaryState {
  error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App render error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#FAFAFA] text-[#0A0A0A] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#0A0A0A] p-6 space-y-4">
            <h1 className="text-lg font-medium">Terjadi Kesalahan Tampilan</h1>
            <p className="text-xs text-[#737373] font-mono break-words">
              {this.state.error.message}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs uppercase bg-[#0A0A0A] text-white cursor-pointer"
              >
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('halden_workspace_cashflow_v1');
                  } catch {
                    // ignore
                  }
                  window.location.href = '/';
                }}
                className="px-4 py-2 text-xs uppercase border border-[#E5E5E5] cursor-pointer"
              >
                Reset Cache & Login Ulang
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
