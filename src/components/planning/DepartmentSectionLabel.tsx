import { Utensils, Wine } from "lucide-react";
import type { Department } from "../../types";

export interface DepartmentSectionLabelProps {
  department: Department;
  label: string;
  count: number;
  unit?: string;
}

export function DepartmentSectionLabel({
  department,
  label,
  count,
  unit,
}: DepartmentSectionLabelProps) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {department === "SALLE" ? (
        <Wine className="w-3 h-3 text-sky-500" />
      ) : (
        <Utensils className="w-3 h-3 text-amber-500" />
      )}
      {label} · {count}
      {unit ? ` ${unit}` : ""}
    </span>
  );
}
