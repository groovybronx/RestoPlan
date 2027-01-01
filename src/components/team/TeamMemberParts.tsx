import { Edit3, Trash2 } from "lucide-react";
import type { Employee } from "../../types";
import { DAYS } from "../../utils/time";
import { formatSignedHours } from "./teamHelpers";

export function ContractDeltaBadge({
  delta,
  parenthesized = false,
  className = "",
}: {
  delta: number;
  parenthesized?: boolean;
  className?: string;
}) {
  const tone =
    delta > 0
      ? "text-warning-fg"
      : delta < 0
        ? "text-info-fg"
        : "text-success-fg";
  const formatted = formatSignedHours(delta);

  return (
    <span className={`font-semibold ${tone} ${className}`}>
      {parenthesized ? `(${formatted})` : formatted}
    </span>
  );
}

export function FixedRestDaysPills({
  fixedRestDays,
}: {
  fixedRestDays: readonly number[];
}) {
  return (
    <>
      {fixedRestDays.map((dayIdx) => (
        <span
          key={dayIdx}
          className="px-1.5 py-0.5 rounded-full rp-badge-accent text-[10px] font-semibold"
        >
          {DAYS[dayIdx]?.short.slice(0, 2)}
        </span>
      ))}
    </>
  );
}

export function EmployeeRowActions({
  employee,
  onEdit,
  onDelete,
  iconSize = "w-4 h-4",
}: {
  employee: Employee;
  onEdit: (employee: Employee) => void;
  onDelete: (employeeId: string) => void;
  iconSize?: string;
}) {
  const fullName = `${employee.firstName} ${employee.lastName}`;
  return (
    <div className="inline-flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={() => onEdit(employee)}
        aria-label={`Modifier ${fullName}`}
        className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover"
        title="Modifier"
      >
        <Edit3 className={iconSize} />
      </button>
      <button
        type="button"
        onClick={() => onDelete(employee.id)}
        aria-label={`Supprimer ${fullName}`}
        className="p-1.5 rounded-lg text-fg-muted hover:text-danger-fg hover:bg-danger-soft"
        title="Supprimer"
      >
        <Trash2 className={iconSize} />
      </button>
    </div>
  );
}
