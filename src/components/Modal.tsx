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
