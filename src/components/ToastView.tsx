import { AlertTriangle, Check, Info } from "lucide-react";
import type { ToastState } from "../types";

export function ToastView({ toast }: { toast: ToastState }) {
  const isError = toast.type === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-md text-sm font-medium no-print"
      style={{
        backgroundColor: isError
          ? "var(--rp-toast-error-bg)"
          : toast.type === "info"
            ? "var(--rp-toast-info-bg)"
            : "var(--rp-toast-success-bg)",
        borderColor: isError
          ? "var(--rp-toast-error-border)"
          : toast.type === "info"
            ? "var(--rp-toast-info-border)"
            : "var(--rp-toast-success-border)",
      }}
    >
      {isError ? (
        <AlertTriangle className="w-4 h-4 text-danger" />
      ) : toast.type === "info" ? (
        <Info className="w-4 h-4 text-info" />
      ) : (
        <Check className="w-4 h-4 text-success" />
      )}
      <span className="text-toast-fg">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
          }}
          className="ml-2 px-2.5 py-1 rounded-lg bg-toast-action hover:bg-toast-action-hover text-toast-fg text-xs font-semibold"
        >
          {toast.action.label}
        </button>
      )}
    </div>
  );
}
