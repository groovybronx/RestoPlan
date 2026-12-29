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
      <div className="w-full max-w-sm bg-[#111827] border border-slate-800 rounded-2xl shadow-2xl p-5 space-y-4">
        <div>
          <h3
            id="confirm-dialog-title"
            className="text-sm font-bold text-white"
          >
            {title}
          </h3>
          <p className="text-xs text-slate-300 mt-1.5">{description}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            autoFocus
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
