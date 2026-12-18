import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

declare global {
  interface Window {
    __lwAppMounted?: boolean;
  }
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    const msg = error?.message || "";
    if (
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("error loading dynamically imported module") ||
      msg.includes("Importing a module script failed") ||
      msg.includes("Loading chunk") ||
      msg.includes("Invalid hook call") ||
      msg.includes("reading 'useState'") ||
      msg.includes("reading 'useEffect'") ||
      msg.includes("reading 'useRef'") ||
      msg.includes("reading 'useContext'") ||
      msg.includes("reading 'useMemo'") ||
      msg.includes("reading 'useCallback'")
    ) {
      if (typeof window !== "undefined") {
        const key = "lw_boundary_dyn_retry";
        const last = Number(sessionStorage.getItem(key) || "0");
        if (Date.now() - last > 6000) {
          sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
        }
      }
    }
  }

  handleReload = () => {
    if (typeof window !== "undefined") {
      try {
        if ("caches" in window && window.caches && typeof window.caches.keys === "function") {
          window.caches.keys().then((keys) => {
            keys.forEach((k) => window.caches.delete(k));
          });
        }
      } catch {}
      window.location.reload();
    }
  };

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    if (this.state.error) {
      const msg = this.state.error.message || "";
      const isDyn =
        msg.includes("Failed to fetch dynamically imported module") ||
        msg.includes("dynamically imported module") ||
        msg.includes("Invalid hook call") ||
        msg.includes("reading 'useState'");

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#060D1E] text-slate-100 p-6">
          <div className="max-w-md w-full rounded-2xl border border-amber-400/30 bg-[#0F172A] p-6 text-center space-y-4">
            <h2 className="text-lg font-bold text-amber-400">
              {isDyn ? "Updating Application..." : "Something went wrong"}
            </h2>
            <p className="text-xs text-slate-300 break-words leading-relaxed">
              {isDyn
                ? "The application was updated or reloaded on the server. Click Reload to load the latest version."
                : msg || "Unexpected application error."}
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 rounded-xl bg-amber-400 text-[#060D1E] text-xs font-bold cursor-pointer hover:bg-amber-300 transition-colors"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2 rounded-xl border border-white/20 bg-white/10 text-white text-xs font-semibold cursor-pointer hover:bg-white/15 transition-colors"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

window.__lwAppMounted = true;
try {
  sessionStorage.removeItem("lw_boot_script_retry");
  sessionStorage.removeItem("lw_preload_retry");
} catch {}

createRoot(document.getElementById("root")!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
