import { AlertTriangle, X } from "lucide-react";

interface StorageErrorBannerProps {
  message: string;
  onDismiss: () => void;
  onExport?: () => void;
}

export function StorageErrorBanner({
  message,
  onDismiss,
  onExport,
}: StorageErrorBannerProps) {
  return (
    <div
      role="alert"
      className="fixed top-0 inset-x-0 z-[60] flex items-center gap-3 px-4 py-2.5 border-b text-sm text-white no-print"
      style={{
        backgroundColor: "var(--rp-banner-error-bg)",
        borderColor: "var(--rp-banner-error-border)",
      }}
    >
      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
      <span className="flex-1">{message}</span>
      {onExport && (
        <button
          type="button"
          onClick={onExport}
          className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
        >
          Exporter maintenant
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fermer l'alerte de stockage"
        className="p-1 rounded-lg hover:bg-white/15"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
