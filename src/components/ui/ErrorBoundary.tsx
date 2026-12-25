import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erreur interface JEUX1THEODORE:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0E101E] text-[#F1F3FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl border border-[#2C3354] bg-[#171B30] p-7 text-center space-y-5 shadow-2xl">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FB7185]/15 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-[#FB7185]" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-extrabold text-white">
                Oups, un petit imprévu !
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                L’interface a rencontré un souci momentané. Recharge la page pour retrouver ton salon instantanément.
              </p>
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[48px] rounded-xl bg-[#FF6B57] hover:bg-[#FF8270] text-[#0E101E] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Recharger JEUX1THEODORE
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
