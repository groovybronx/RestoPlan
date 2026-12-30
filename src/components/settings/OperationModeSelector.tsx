import type { OperationMode } from "../../types";

export const OPERATION_MODES: ReadonlyArray<{
  id: OperationMode;
  label: string;
  desc: string;
}> = [
  { id: "COUPURE", label: "Coupure", desc: "Midi + Soir" },
  { id: "CONTINU", label: "Continu", desc: "Service unique" },
  { id: "MIXTE", label: "Mixte", desc: "Selon les jours" },
];

export interface OperationModeSelectorProps {
  value: OperationMode;
  onChange: (mode: OperationMode) => void;
}

export function OperationModeSelector({
  value,
  onChange,
}: OperationModeSelectorProps) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {OPERATION_MODES.map((mode) => (
        <button
          type="button"
          key={mode.id}
          onClick={() => onChange(mode.id)}
          className={`p-3 rounded-xl border text-left transition-all ${
            value === mode.id
              ? "bg-indigo-500/15 border-indigo-500 text-fg"
              : "bg-subtle border-border text-fg-muted hover:border-border-strong"
          }`}
        >
          <div className="text-xs font-bold">{mode.label}</div>
          <div className="text-[10px] text-fg-muted mt-0.5">{mode.desc}</div>
        </button>
      ))}
    </div>
  );
}
