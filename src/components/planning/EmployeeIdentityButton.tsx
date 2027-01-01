import type { Department, Employee } from "../../types";
import { formatEmployeeStatusLabel } from "../../utils/labels";
import { getAvatarTone, getInitials } from "./employeeGridHelpers";

export interface EmployeeIdentityButtonProps {
  employee: Employee;
  department: Department;
  onClick: () => void;
  contractSuffix?: string;
  className?: string;
}

export function EmployeeIdentityButton({
  employee,
  department,
  onClick,
  contractSuffix = "",
  className = "w-full h-full px-3 py-2 text-left flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500",
}: EmployeeIdentityButtonProps) {
  const subtitle =
    employee.status === "EXTRA"
      ? formatEmployeeStatusLabel("EXTRA")
      : employee.weeklyContractHours !== null
        ? `${employee.weeklyContractHours}h${contractSuffix}`
        : formatEmployeeStatusLabel("CONTRACT");

  return (
    <button type="button" onClick={onClick} className={className}>
      <div
        className={`w-8 h-8 rounded-full border text-[11px] font-bold flex items-center justify-center shrink-0 ${getAvatarTone(department)}`}
      >
        {getInitials(employee)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-semibold text-fg truncate leading-tight">
          {employee.firstName} {employee.lastName}
        </div>
        <div className="text-[10px] font-medium text-fg-muted mt-0.5">
          {subtitle}
        </div>
      </div>
    </button>
  );
}
