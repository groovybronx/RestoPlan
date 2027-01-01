import { ShieldCheck } from "lucide-react";
import type { Employee } from "../types";

export interface EmployeeStatusBadgeProps {
  employee: Pick<Employee, "status" | "weeklyContractHours">;
  isManager?: boolean;
  extraOnly?: boolean;
  compact?: boolean;
}

export function EmployeeStatusBadge({
  employee,
  isManager = false,
  extraOnly = false,
  compact = false,
}: EmployeeStatusBadgeProps) {
  const textSize = compact ? "text-[9px]" : "text-[10px]";

  return (
    <>
      {employee.status === "EXTRA" ? (
        <span
          className={`${textSize} font-bold px-1.5 py-0.5 rounded rp-badge-warning`}
        >
          EXTRA
        </span>
      ) : !extraOnly ? (
        <span
          className={`${textSize} font-semibold px-1.5 py-0.5 rounded rp-badge-success`}
        >
          {employee.weeklyContractHours}h
        </span>
      ) : null}
      {isManager && (
        <span
          className={`inline-flex items-center gap-0.5 ${textSize} font-semibold px-1.5 py-0.5 rounded rp-badge-accent`}
        >
          <ShieldCheck className="w-3 h-3" />
          Resp.
        </span>
      )}
    </>
  );
}
