import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Lock, LockOpen, User } from "lucide-react";
import { isTemplateSlotOpen } from "../../domain/weekTemplates";
import {
  FALLBACK_ROLE_COLOR,
  getRoleCardTintStyle,
} from "../../styles/palette";
import type {
  Role,
  RolesMap,
  ServiceType,
  Settings,
  WeekTemplate,
  WeekTemplateShift,
} from "../../types";
import { DAYS, formatServiceLabel } from "../../utils/time";
import { ServiceIcon } from "../ServiceIcon";
import type { StudioDragPayload } from "./StudioPalette";

interface GridTemplateShiftCardProps {
  shift: WeekTemplateShift;
  role: Role | undefined;
  employeeLabel: string | null;
  onEdit: () => void;
}

function GridTemplateShiftCard({
  shift,
  role,
  employeeLabel,
  onEdit,
}: GridTemplateShiftCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `grid_shift_${shift.id}`,
    data: { kind: "grid_shift", shift } satisfies StudioDragPayload,
  });

  const color = role?.color ?? FALLBACK_ROLE_COLOR;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={onEdit}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEdit();
        }
      }}
      style={{
        ...getRoleCardTintStyle(color, { borderAlpha: "55" }),
        opacity: isDragging ? 0.35 : 1,
      }}
      title="Cliquer pour éditer les horaires ou pré-assigner un équipier · Glisser pour déplacer"
      className="px-2 py-1.5 rounded-md border cursor-grab active:cursor-grabbing text-[10px] leading-tight select-none transition-all hover:brightness-97 dark:hover:brightness-110"
    >
      <div className="font-semibold text-fg truncate">
        {role?.name ?? "Poste"}
      </div>
      <div className="text-[9px] text-fg-muted tabular-nums mt-0.5">
        {shift.startTime}–{shift.endTime}
      </div>
      {employeeLabel && (
        <div className="mt-0.5 inline-flex items-center gap-1 px-1 py-0.2 rounded bg-accent/15 text-accent font-medium text-[9px] max-w-full truncate">
          <User className="w-2.5 h-2.5 shrink-0" />
          <span className="truncate">{employeeLabel}</span>
        </div>
      )}
    </div>
  );
}

interface DroppableStudioCellProps {
  dayOfWeek: number;
  service: ServiceType;
  isOpen: boolean;
  shifts: WeekTemplateShift[];
  rolesMap: RolesMap;
  employeeNameById: ReadonlyMap<string, string>;
  onToggleOpen: () => void;
  onEditShift: (shift: WeekTemplateShift) => void;
}

function DroppableStudioCell({
  dayOfWeek,
  service,
  isOpen,
  shifts,
  rolesMap,
  employeeNameById,
  onToggleOpen,
  onEditShift,
}: DroppableStudioCellProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `studio_cell_${dayOfWeek}_${service}`,
    data: { dayOfWeek, service },
  });

  return (
    <td
      ref={setNodeRef}
      className={`border-r border-b border-border p-1.5 align-top min-w-[120px] transition-colors ${
        !isOpen
          ? "bg-subtle/70"
          : isOver
            ? "bg-accent/15 ring-2 ring-inset ring-accent/50"
            : "bg-surface/40"
      }`}
    >
      <div className="flex items-center justify-between gap-1 mb-1.5">
        <span className="text-[10px] font-medium text-fg-muted">
          {isOpen
            ? `${shifts.length} poste${shifts.length > 1 ? "s" : ""}`
            : "Fermé"}
        </span>
        <button
          type="button"
          onClick={onToggleOpen}
          title={
            isOpen
              ? "Fermer ce service dans ce modèle"
              : "Ouvrir ce service dans ce modèle"
          }
          aria-label={
            isOpen
              ? `Fermer ${DAYS[dayOfWeek]?.label} ${service}`
              : `Ouvrir ${DAYS[dayOfWeek]?.label} ${service}`
          }
          className={`p-1 rounded transition-colors ${
            isOpen
              ? "text-fg-muted hover:text-fg hover:bg-hover"
              : "text-danger-fg bg-danger-soft hover:bg-danger/20"
          }`}
        >
          {isOpen ? (
            <LockOpen className="w-3 h-3" />
          ) : (
            <Lock className="w-3 h-3" />
          )}
        </button>
      </div>

      {isOpen ? (
        <div className="space-y-1 min-h-[56px]">
          {shifts.map((shift) => (
            <GridTemplateShiftCard
              key={shift.id}
              shift={shift}
              role={rolesMap[shift.roleId]}
              employeeLabel={
                shift.employeeId
                  ? (employeeNameById.get(shift.employeeId) ?? "Équipier")
                  : null
              }
              onEdit={() => onEditShift(shift)}
            />
          ))}
          {shifts.length === 0 && (
            <div className="h-[52px] rounded-md border border-dashed border-border/70 flex items-center justify-center text-[10px] text-fg-muted/70 text-center px-1">
              Déposer ici
            </div>
          )}
        </div>
      ) : (
        <div className="h-[52px] flex items-center justify-center text-[10px] italic text-fg-muted/60">
          Service fermé
        </div>
      )}
    </td>
  );
}

interface StudioGridProps {
  selectedTemplate: WeekTemplate;
  settings: Settings;
  activeServices: ServiceType[];
  rolesMap: RolesMap;
  employeeNameById: ReadonlyMap<string, string>;
  onToggleSlotOpen: (dayOfWeek: number, service: ServiceType) => void;
  onEditShift: (shift: WeekTemplateShift) => void;
}

export function StudioGrid({
  selectedTemplate,
  settings,
  activeServices,
  rolesMap,
  employeeNameById,
  onToggleSlotOpen,
  onEditShift,
}: StudioGridProps) {
  return (
    <div className="rp-card overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-subtle border-b border-border">
            <th className="px-3 py-2.5 text-left text-xs font-bold text-fg-secondary w-24 border-r border-border">
              Service
            </th>
            {DAYS.map((d) => (
              <th
                key={d.index}
                className="px-2 py-2.5 text-left text-xs font-bold text-fg-secondary border-r border-border last:border-r-0"
              >
                {d.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {activeServices.map((srv) => (
            <tr key={srv}>
              <th
                scope="row"
                className="px-3 py-2.5 text-left text-xs font-bold text-fg border-r border-b border-border bg-subtle/40 align-top"
              >
                <div className="flex items-center gap-1.5">
                  <ServiceIcon service={srv} size="md" />
                  <span>{formatServiceLabel(srv, settings.operationMode)}</span>
                </div>
              </th>
              {DAYS.map((d) => {
                const isOpen = isTemplateSlotOpen(
                  selectedTemplate,
                  settings,
                  d.index,
                  srv,
                );
                const cellShifts = selectedTemplate.shifts.filter(
                  (s) => s.dayOfWeek === d.index && s.service === srv,
                );
                return (
                  <DroppableStudioCell
                    key={`${d.index}_${srv}`}
                    dayOfWeek={d.index}
                    service={srv}
                    isOpen={isOpen}
                    shifts={cellShifts}
                    rolesMap={rolesMap}
                    employeeNameById={employeeNameById}
                    onToggleOpen={() => onToggleSlotOpen(d.index, srv)}
                    onEditShift={onEditShift}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
