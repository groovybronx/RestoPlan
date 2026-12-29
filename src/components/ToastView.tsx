import { AlertTriangle, Check, Info } from "lucide-react";
import type { ToastState } from "../types";

export function ToastView({ toast }: { toast: ToastState }) {
  return (
        <div
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-md text-sm font-medium no-print"
          style={{
            backgroundColor:
              toast.type === "error"
                ? "rgba(127,29,29,0.92)"
                : toast.type === "info"
                  ? "rgba(30,41,59,0.95)"
                  : "rgba(6,78,59,0.92)",
            borderColor:
              toast.type === "error"
                ? "rgba(239,68,68,0.4)"
                : toast.type === "info"
                  ? "rgba(148,163,184,0.3)"
                  : "rgba(16,185,129,0.4)",
          }}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4 text-rose-300" />
          ) : toast.type === "info" ? (
            <Info className="w-4 h-4 text-sky-300" />
          ) : (
            <Check className="w-4 h-4 text-emerald-300" />
          )}
          <span className="text-white">{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.onClick();
              }}
              className="ml-2 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
            >
              {toast.action.label}
            </button>
          )}
        </div>
  );
}
