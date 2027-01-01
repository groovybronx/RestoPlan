import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Lock,
  UserX,
} from "lucide-react";
import type { HalfDayConfigGetter } from "../../domain/analytics";
import type {
  SkippedAbsenceEntry,
  WeekTemplatePreview,
} from "../../domain/weekTemplates";
import type {
  DateInfo,
  OperationMode,
  RolesMap,
  ServiceType,
  UnderstaffedSlot,
  WeekTemplate,
  WeekTemplateShift,
} from "../../types";
import { employeeSlotKey } from "../../utils/keys";
import { formatServiceLabel } from "../../utils/time";

export interface PreviewEmployeeRow {
  employeeId: string;
  label: string;
  status: "active" | "inactive" | "missing";
  shiftsByDay: Map<number, WeekTemplateShift[]>;
}

interface WeekTemplatePreviewPanelProps {
  selectedTemplate: WeekTemplate | null;
  preview: WeekTemplatePreview | null;
  periodLabel: string;
  cannotApplyReason: string | null;
  weekDates: DateInfo[];
  activeServices: ServiceType[];
  operationMode: OperationMode;
  rolesMap: RolesMap;
  employeeRows: PreviewEmployeeRow[];
  skippedAbsenceLookup: ReadonlyMap<string, SkippedAbsenceEntry>;
  understaffedByDate: ReadonlyMap<string, UnderstaffedSlot[]>;
  getHalfDayConfig: HalfDayConfigGetter;
}

export function WeekTemplatePreviewPanel({
  selectedTemplate,
  preview,
  periodLabel,
  cannotApplyReason,
  weekDates,
  activeServices,
  operationMode,
  rolesMap,
  employeeRows,
  skippedAbsenceLookup,
  understaffedByDate,
  getHalfDayConfig,
}: WeekTemplatePreviewPanelProps) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
      {!selectedTemplate || !preview ? (
        <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center text-fg-muted p-6">
          <CalendarRange className="w-10 h-10 mb-3 opacity-30" />
          <p className="text-sm font-semibold text-fg">
            Prévisualisation de la semaine type
          </p>
          <p className="text-xs mt-1 max-w-md">
            Sélectionnez un modèle à gauche ou enregistrez la semaine en cours
            pour inspecter son rendu sur {periodLabel} avant de
            l&apos;appliquer.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl border border-border bg-subtle/40">
              <div className="text-[11px] text-fg-muted">
                Créneaux appliqués
              </div>
              <div className="text-base font-bold text-fg mt-0.5">
                {preview.plannedShifts.length}
                <span className="text-xs font-normal text-fg-muted ml-1">
                  / {selectedTemplate.shifts.length}
                </span>
              </div>
            </div>
            <div className="p-3 rounded-xl border border-border bg-subtle/40">
              <div className="text-[11px] text-fg-muted">Couverture prévue</div>
              <div className="text-base font-bold text-fg mt-0.5">
                {preview.analytics.coverageRate}%
              </div>
            </div>
            <div
              className={`p-3 rounded-xl border ${
                preview.totalMissingPositions > 0
                  ? "border-warning-border bg-warning-soft"
                  : "border-success-border bg-success-soft"
              }`}
            >
              <div className="text-[11px] text-fg-muted">Postes à pourvoir</div>
              <div
                className={`text-base font-bold mt-0.5 flex items-center gap-1.5 ${
                  preview.totalMissingPositions > 0
                    ? "text-warning-fg"
                    : "text-success-fg"
                }`}
              >
                {preview.totalMissingPositions > 0 ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {preview.totalMissingPositions}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-border bg-subtle/40">
              <div className="text-[11px] text-fg-muted">
                Créneaux remplacés
              </div>
              <div className="text-base font-bold text-fg mt-0.5">
                {preview.replacedShiftCount}
              </div>
            </div>
          </div>

          {/* Warnings */}
          {cannotApplyReason && (
            <div className="p-3 rounded-xl rp-alert-danger text-xs flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cannotApplyReason}</span>
            </div>
          )}

          {(preview.skippedAbsences.length > 0 ||
            preview.skippedInactiveEmployees.length > 0 ||
            preview.skippedClosedSlots > 0 ||
            preview.skippedMissingRoles > 0) && (
            <div className="p-3 rounded-xl rp-alert-warning text-xs space-y-1.5">
              <div className="font-semibold text-warning-fg flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Ajustements automatiques sur cette semaine
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-warning-fg/90">
                {preview.skippedAbsences.length > 0 && (
                  <li>
                    {preview.skippedAbsences.length} créneau
                    {preview.skippedAbsences.length > 1 ? "x" : ""} ignoré
                    {preview.skippedAbsences.length > 1 ? "s" : ""} pour absence
                    (poste laissé à pourvoir) :{" "}
                    {preview.skippedAbsences
                      .slice(0, 3)
                      .map((a) => `${a.employeeName} (${a.absenceShort})`)
                      .join(", ")}
                    {preview.skippedAbsences.length > 3
                      ? ` +${preview.skippedAbsences.length - 3}`
                      : ""}
                    .
                  </li>
                )}
                {preview.skippedInactiveEmployees.length > 0 && (
                  <li>
                    {preview.skippedInactiveEmployees.length} créneau
                    {preview.skippedInactiveEmployees.length > 1
                      ? "x"
                      : ""}{" "}
                    d&apos;équipier archivé ou supprimé non appliqués (poste
                    laissé à pourvoir).
                  </li>
                )}
                {preview.skippedClosedSlots > 0 && (
                  <li>
                    {preview.skippedClosedSlots} créneau
                    {preview.skippedClosedSlots > 1 ? "x" : ""} sur un service
                    actuellement fermé ignoré
                    {preview.skippedClosedSlots > 1 ? "s" : ""}.
                  </li>
                )}
                {preview.skippedMissingRoles > 0 && (
                  <li>
                    {preview.skippedMissingRoles} créneau
                    {preview.skippedMissingRoles > 1 ? "x" : ""} lié
                    {preview.skippedMissingRoles > 1 ? "s" : ""} à un poste
                    supprimé ignoré
                    {preview.skippedMissingRoles > 1 ? "s" : ""}.
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* Preview grid */}
          <div className="rounded-xl border border-border overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[680px]">
              <thead>
                <tr className="bg-subtle/60 border-b border-border">
                  <th className="text-left px-3 py-2 font-semibold text-fg-secondary w-36">
                    Équipier
                  </th>
                  {weekDates.map((d) => (
                    <th
                      key={d.iso}
                      className="text-left px-2 py-2 font-semibold text-fg-secondary border-l border-border/60"
                    >
                      <div className="capitalize">{d.short}</div>
                      <div className="text-[10px] font-normal text-fg-muted">
                        {d.dayNum} {d.monthShort}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {employeeRows.map((row) => (
                  <tr
                    key={row.employeeId}
                    className="border-b border-border/60 last:border-b-0"
                  >
                    <td className="px-3 py-2 align-top font-medium text-fg">
                      <div className="flex items-center gap-1.5">
                        {row.status !== "active" && (
                          <UserX className="w-3.5 h-3.5 text-danger shrink-0" />
                        )}
                        <span
                          className={
                            row.status !== "active"
                              ? "line-through text-fg-muted"
                              : ""
                          }
                        >
                          {row.label}
                        </span>
                      </div>
                      {row.status !== "active" && (
                        <div className="text-[10px] text-danger-fg">
                          {row.status === "missing" ? "Supprimé" : "Archivé"}
                        </div>
                      )}
                    </td>
                    {weekDates.map((d) => {
                      const dayShifts = row.shiftsByDay.get(d.dayOfWeek) ?? [];
                      return (
                        <td
                          key={d.iso}
                          className="px-1.5 py-1.5 align-top border-l border-border/60"
                        >
                          <div className="space-y-1">
                            {dayShifts.map((shift, idx) => {
                              const role = rolesMap[shift.roleId];
                              const absEntry = shift.employeeId
                                ? skippedAbsenceLookup.get(
                                    employeeSlotKey(
                                      shift.employeeId,
                                      shift.dayOfWeek,
                                      shift.service,
                                    ),
                                  )
                                : undefined;
                              const isSkipped =
                                row.status !== "active" ||
                                Boolean(absEntry) ||
                                !role ||
                                !activeServices.includes(shift.service) ||
                                !getHalfDayConfig(d.dayOfWeek, shift.service)
                                  .isOpen;

                              return (
                                <div
                                  key={`${shift.service}-${idx}`}
                                  className={`px-1.5 py-1 rounded-md border text-[10px] leading-tight ${
                                    isSkipped
                                      ? "bg-subtle/60 border-dashed border-border text-fg-muted opacity-75"
                                      : "bg-surface border-border"
                                  }`}
                                  style={
                                    !isSkipped && role
                                      ? {
                                          borderLeftWidth: 3,
                                          borderLeftColor: role.color,
                                        }
                                      : undefined
                                  }
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span
                                      className={`font-semibold truncate ${
                                        isSkipped ? "line-through" : ""
                                      }`}
                                    >
                                      {role?.name ?? "Poste supprimé"}
                                    </span>
                                    {absEntry ? (
                                      <span className="px-1 rounded bg-info-soft text-info-fg font-bold text-[9px] shrink-0">
                                        {absEntry.absenceShort}
                                      </span>
                                    ) : (
                                      <span className="text-[9px] text-fg-muted shrink-0">
                                        {formatServiceLabel(
                                          shift.service,
                                          operationMode,
                                        )}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[9px] text-fg-muted mt-0.5">
                                    {shift.startTime}–{shift.endTime}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Vacant positions row */}
                {preview.totalMissingPositions > 0 && (
                  <tr className="bg-warning-soft border-t-2 border-warning-border">
                    <td className="px-3 py-2 align-top font-bold text-warning-fg">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Postes à pourvoir
                      </div>
                      <div className="text-[10px] font-normal text-warning-fg/85 mt-0.5">
                        Affichés sur le planning après application
                      </div>
                    </td>
                    {weekDates.map((d) => {
                      const missing = understaffedByDate.get(d.iso) ?? [];
                      return (
                        <td
                          key={d.iso}
                          className="px-1.5 py-1.5 align-top border-l border-warning-border/60"
                        >
                          <div className="space-y-1">
                            {missing.map((slot) => {
                              const role = rolesMap[slot.roleId];
                              return (
                                <div
                                  key={`${slot.service}-${slot.roleId}`}
                                  className="px-1.5 py-1 rounded-md border border-dashed border-warning-border bg-warning-soft text-[10px] text-warning-fg leading-tight"
                                >
                                  <div className="font-semibold truncate">
                                    {role?.name ?? slot.roleId} ×{slot.missing}
                                  </div>
                                  <div className="text-[9px] text-warning-fg/80">
                                    {formatServiceLabel(
                                      slot.service,
                                      operationMode,
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
