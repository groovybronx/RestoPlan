import { X } from "lucide-react";
import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";

interface ModalProps {
  onClose: () => void;
  titleId: string;
  variant?: "center" | "drawer";
  children: ReactNode;
}

const VARIANT_CLASSES: Record<NonNullable<ModalProps["variant"]>, string> = {
  center: "open:flex items-center justify-center p-4",
  drawer: "open:flex justify-end",
};

/**
 * Accessible modal built on the native <dialog> element: focus trap, Escape to
 * close, focus restoration and backdrop click are handled by the platform.
 * Children render the visual panel; the dialog itself covers the viewport.
 */
export function Modal({
  onClose,
  titleId,
  variant = "center",
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className={`fixed inset-0 m-0 h-full max-h-none w-full max-w-none bg-transparent text-inherit backdrop:bg-black/70 backdrop:backdrop-blur-sm ${VARIANT_CLASSES[variant]}`}
    >
      {children}
    </dialog>
  );
}

export interface ModalHeaderProps {
  titleId: string;
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
  onClose: () => void;
  closeLabel?: string;
  titleClassName?: string;
  subtitleClassName?: string;
  className?: string;
}

export function ModalHeader({
  titleId,
  title,
  subtitle,
  leading,
  actions,
  onClose,
  closeLabel = "Fermer",
  titleClassName = "text-sm font-bold text-fg",
  subtitleClassName = "text-xs text-fg-muted",
  className = "px-5 py-4",
}: ModalHeaderProps) {
  return (
    <div
      className={`flex items-center justify-between gap-4 border-b border-border shrink-0 ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {leading}
        <div className="min-w-0">
          <h3 id={titleId} className={titleClassName}>
            {title}
          </h3>
          {subtitle !== undefined && (
            <p className={subtitleClassName}>{subtitle}</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {actions}
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
