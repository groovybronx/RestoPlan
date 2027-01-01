import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Check, Lock, LockOpen, User } from "lucide-react";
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
  isPreviewTarget: boolean;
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
  isPreviewTarget,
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
        !isOpen && !isOver
          ? "bg-subtle/70"
          : isOver
            ? "bg-accent/20 ring-2 ring-inset ring-accent"
            : isPreviewTarget
              ? "bg-accent/12 ring-2 ring-inset ring-accent/55"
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

const DAY_PRESETS: readonly { label: string; days: readonly number[] }[] = [
  { label: "Lun–Ven", days: [0, 1, 2, 3, 4] },
  { label: "Sam–Dim", days: [5, 6] },
  { label: "Tous", days: [0, 1, 2, 3, 4, 5, 6] },
];

function isSameDaySet(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  return b.every((day) => a.includes(day));
}

interface StudioGridProps {
  selectedTemplate: WeekTemplate;
  settings: Settings;
  activeServices: ServiceType[];
  rolesMap: RolesMap;
  employeeNameById: ReadonlyMap<string, string>;
  selectedDays: number[];
  previewService: ServiceType | null;
  previewTargetDays: number[];
  onToggleDay: (dayOfWeek: number) => void;
  onSetSelectedDays: (days: number[]) => void;
  onToggleSlotOpen: (dayOfWeek: number, service: ServiceType) => void;
  onEditShift: (shift: WeekTemplateShift) => void;
}

export function StudioGrid({
  selectedTemplate,
  settings,
  activeServices,
  rolesMap,
  employeeNameById,
  selectedDays,
  previewService,
  previewTargetDays,
  onToggleDay,
  onSetSelectedDays,
  onToggleSlotOpen,
  onEditShift,
}: StudioGridProps) {
  return (
    <div className="rp-card overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border bg-subtle/40">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-fg-secondary mr-1">
            Colonnes cibles :
          </span>
          {DAY_PRESETS.map((preset) => {
            const active = isSameDaySet(selectedDays, preset.days);
            return (
              <button
                key={preset.label}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onSetSelectedDays(active ? [] : [...preset.days])
                }
                className={`h-6 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                  active
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-border bg-surface text-fg-secondary hover:bg-hover"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
          {selectedDays.length > 0 && (
            <button
              type="button"
              onClick={() => onSetSelectedDays([])}
              className="h-6 px-2 rounded-md text-[11px] font-medium text-fg-muted hover:text-fg hover:bg-hover transition-colors"
            >
              Effacer
            </button>
          )}
        </div>

        <span className="text-[11px] text-fg-muted">
          {selectedDays.length > 0
            ? `${selectedDays.length} jour${selectedDays.length > 1 ? "s" : ""} sélectionné${selectedDays.length > 1 ? "s" : ""} — les créneaux fermés seront ignorés`
            : "Cliquez sur un jour pour déposer un poste sur plusieurs colonnes"}
        </span>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-subtle border-b border-border">
            <th className="px-3 py-2.5 text-left text-xs font-bold text-fg-secondary w-24 border-r border-border">
              Service
            </th>
            {DAYS.map((d) => {
              const isSelected = selectedDays.includes(d.index);
              return (
                <th
                  key={d.index}
                  className={`p-0 text-left text-xs font-bold border-r border-border last:border-r-0 transition-colors ${
                    isSelected
                      ? "bg-accent/15 text-accent"
                      : "text-fg-secondary"
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onToggleDay(d.index)}
                    title={
                      isSelected
                        ? `Retirer ${d.label} de la sélection multi-colonnes`
                        : `Ajouter ${d.label} à la sélection multi-colonnes`
                    }
                    className="w-full px-2 py-2.5 flex items-center justify-between gap-1 text-left hover:bg-hover/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                  >
                    <span>{d.label}</span>
                    <span
                      aria-hidden="true"
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? "border-accent bg-accent text-on-solid"
                          : "border-border bg-surface"
                      }`}
                    >
                      {isSelected && (
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      )}
                    </span>
                  </button>
                </th>
              );
            })}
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
                const isPreviewTarget =
                  previewService === srv && previewTargetDays.includes(d.index);
                return (
                  <DroppableStudioCell
                    key={`${d.index}_${srv}`}
                    dayOfWeek={d.index}
                    service={srv}
                    isOpen={isOpen}
                    isPreviewTarget={isPreviewTarget}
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
