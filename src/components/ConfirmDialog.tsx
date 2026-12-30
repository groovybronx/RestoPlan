import { Modal } from "./Modal";

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal onClose={onCancel} titleId="confirm-dialog-title">
      <div className="w-full max-w-sm rp-card shadow-2xl p-5 space-y-4">
        <div>
          <h3 id="confirm-dialog-title" className="text-sm font-bold text-fg">
            {title}
          </h3>
          <p className="text-xs text-fg-secondary mt-1.5">{description}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            autoFocus
            className="rp-btn-secondary"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rp-btn-danger"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
