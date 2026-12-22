import React from 'react';
import { AlertTriangle, RotateCcw, RefreshCw } from 'lucide-react';

export interface ModuleErrorBoundaryProps {
  children: React.ReactNode;
  moduleName?: string;
}

const CHUNK_RELOAD_KEY = 'slep_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15000;

export function isChunkLoadError(error: unknown): boolean {
  const msg = String((error as { message?: string })?.message || error || '').toLowerCase();
  const name = String((error as { name?: string })?.name || '').toLowerCase();
  return (
    name.includes('chunkloaderror') ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('loading chunk') ||
    msg.includes('loading css chunk')
  );
}

export function intentarRecargaPorNuevaVersion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastTs = parseInt(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0', 10);
    const now = Date.now();
    if (now - lastTs > CHUNK_RELOAD_COOLDOWN_MS) {
      window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // Si sessionStorage no está disponible, no arriesgar bucle infinito
  }
  return false;
}

interface ModuleErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ModuleErrorBoundary extends React.Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  constructor(props: ModuleErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  static getDerivedStateFromError(error: Error): ModuleErrorBoundaryState {
    return {
      hasError: true,
      error
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error(
      `[ModuleErrorBoundary] Error capturado${this.props.moduleName ? ` en "${this.props.moduleName}"` : ''}:`,
      error,
      errorInfo
    );
    if (isChunkLoadError(error)) {
      intentarRecargaPorNuevaVersion();
    }
  }

  private handleRetry = (): void => {
    this.setState({
      hasError: false,
      error: null
    });
  };

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { moduleName } = this.props;
    const esErrorNuevaVersion = isChunkLoadError(this.state.error);
    const rawMessage = this.state.error?.message?.trim() || 'Error inesperado al renderizar este módulo.';
    const summarizedMessage =
      rawMessage.length > 220 ? `${rawMessage.slice(0, 220)}…` : rawMessage;

    return (
      <div
        role="alert"
        className="w-full min-h-[280px] flex items-center justify-center p-6"
      >
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-6 sm:p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/60 text-red-600 dark:text-red-400">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>

          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            SLEP Valle Diguillín · Sistema de Dotación
          </p>

          <h2 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-slate-100">
            {esErrorNuevaVersion
              ? 'Hay una nueva versión disponible'
              : moduleName
              ? `No se pudo cargar el módulo "${moduleName}"`
              : 'Ocurrió un error inesperado'}
          </h2>

          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {esErrorNuevaVersion
              ? 'La plataforma se actualizó recientemente. Recarga la página para descargar los módulos más nuevos.'
              : 'El resto de la aplicación sigue disponible. Puedes intentar cargar nuevamente este apartado o recargar la aplicación completa.'}
          </p>

          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-left">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              Detalle del error
            </p>
            <p className="mt-1 text-xs font-mono text-red-700 dark:text-red-300 break-words">
              {summarizedMessage}
            </p>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleRetry}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reintentar
            </button>

            <button
              type="button"
              onClick={this.handleReload}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Recargar aplicación
            </button>
          </div>
        </div>
      </div>
    );
  }
}
