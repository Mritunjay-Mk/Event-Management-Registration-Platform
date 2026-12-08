import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

const CHUNK_RELOAD_STORAGE_KEY = "ems_chunk_reload_at";

function isDynamicImportError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("failed to fetch dynamically imported module") ||
    lower.includes("importing a module script failed") ||
    lower.includes("error loading dynamically imported module") ||
    lower.includes("outdated optimize dep")
  );
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error?.message || "An unexpected rendering error occurred.",
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("[ui] Uncaught boundary error:", error, info.componentStack);

    if (isDynamicImportError(error?.message || "")) {
      try {
        const lastReload = Number(
          window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || "0"
        );
        if (Date.now() - lastReload > 10_000) {
          window.sessionStorage.setItem(
            CHUNK_RELOAD_STORAGE_KEY,
            String(Date.now())
          );
          window.location.reload();
        }
      } catch {
        // Ignore sessionStorage restrictions
      }
    }
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            Unable to load this view
          </h2>
          <p className="mt-2 text-xs text-slate-600">
            {this.state.errorMessage}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            If you just updated dependencies or restarted the server, reloading
            will fetch the latest bundle.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button type="button" size="sm" onClick={this.handleReload}>
              <RefreshCw className="h-4 w-4" />
              Reload Page
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="/dashboard">Go to Dashboard</a>
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
