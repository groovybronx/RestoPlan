import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronRight,
  Pin,
  Play,
  RotateCcw,
  Save,
} from "lucide-react";
import { useMemo, useState } from "react";
import { getFixedScheduleContradictions } from "../../domain/fixedSchedule";
import type {
  Employee,
  EmployeeFixedSchedule,
  EmployeeFixedShift,
  Role,
  RolesMap,
  ServiceType,
} from "../../types";
import { DAYS } from "../../utils/time";

interface EmployeeFixedScheduleSectionProps {
  employee: Employee;
  roles: Role[];
  rolesMap: RolesMap;
  closedDays: number[];
  activeServices: ServiceType[];
  defaultMidiStart: string;
  defaultMidiEnd: string;
  defaultSoirStart: string;
  defaultSoirEnd: string;
  onSaveFixedSchedule: (
    employeeId: string,
    schedule: EmployeeFixedSchedule,
    fixedRestDays: number[],
  ) => void;
  onCaptureFixedSchedule: (employeeId: string) => void;
  onApplyFixedSchedule: (employeeId: string, lockApplied: boolean) => void;
}

function slotKey(dayOfWeek: number, service: ServiceType): string {
  return `${dayOfWeek}|${service}`;
}

export function EmployeeFixedScheduleSection({
  employee,
  roles,
  rolesMap,
  closedDays,
  activeServices,
  defaultMidiStart,
  defaultMidiEnd,
  defaultSoirStart,
  defaultSoirEnd,
  onSaveFixedSchedule,
  onCaptureFixedSchedule,
  onApplyFixedSchedule,
}: EmployeeFixedScheduleSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [lockApplied, setLockApplied] = useState(true);
  const [editingKey, setEditingKey] = useState<string | null>(null);

  const savedSchedule = employee.fixedSchedule;
  const savedRestDays = employee.fixedRestDays ?? [];
  const [draft, setDraft] = useState<EmployeeFixedSchedule>(() =>
    savedSchedule
      ? {
          autoApplyOnAutoSchedule: savedSchedule.autoApplyOnAutoSchedule,
          shifts: savedSchedule.shifts.map((s) => ({ ...s })),
        }
      : { autoApplyOnAutoSchedule: false, shifts: [] },
  );
  const [draftRestDays, setDraftRestDays] = useState<number[]>(() => [
    ...savedRestDays,
  ]);

  // Sync draft when saved schedule or fixed rest days update externally
  const savedSignature = JSON.stringify({
    schedule: savedSchedule ?? null,
    fixedRestDays: [...savedRestDays].sort((a, b) => a - b),
  });
  const [lastSavedSignature, setLastSavedSignature] = useState(savedSignature);
  if (savedSignature !== lastSavedSignature) {
    setLastSavedSignature(savedSignature);
    setDraft(
      savedSchedule
        ? {
            autoApplyOnAutoSchedule: savedSchedule.autoApplyOnAutoSchedule,
            shifts: savedSchedule.shifts.map((s) => ({ ...s })),
          }
        : { autoApplyOnAutoSchedule: false, shifts: [] },
    );
    setDraftRestDays([...savedRestDays].sort((a, b) => a - b));
  }

  const normalizedDraftRestDays = [...draftRestDays].sort((a, b) => a - b);
  const normalizedSavedRestDays = [...savedRestDays].sort((a, b) => a - b);
  const isDirty =
    JSON.stringify(draft) !==
      JSON.stringify(
        savedSchedule ?? { autoApplyOnAutoSchedule: false, shifts: [] },
      ) ||
    JSON.stringify(normalizedDraftRestDays) !==
      JSON.stringify(normalizedSavedRestDays);

  const draftMap = useMemo(() => {
    const map = new Map<string, EmployeeFixedShift>();
    for (const s of draft.shifts) {
      map.set(slotKey(s.dayOfWeek, s.service), s);
    }
    return map;
  }, [draft.shifts]);

  const workedCount = draft.shifts.filter((s) => s.status === "WORKED").length;
  const restCount = draft.shifts.filter((s) => s.status === "REST").length;

  const contradictions = useMemo(
    () =>
      getFixedScheduleContradictions(
        {
          ...employee,
          fixedRestDays: normalizedDraftRestDays,
          fixedSchedule: draft,
        },
        rolesMap,
      ),
    [employee, normalizedDraftRestDays, draft, rolesMap],
  );

  const defaultRole = useMemo(() => {
    const sorted = [...employee.skills].sort((a, b) => a.priority - b.priority);
    for (const sk of sorted) {
      const r = rolesMap[sk.roleId];
      if (r) return r;
    }
    return roles[0];
  }, [employee.skills, rolesMap, roles]);

  const getDefaultTimes = (service: ServiceType) =>
    service === "MIDI"
      ? { startTime: defaultMidiStart, endTime: defaultMidiEnd }
      : { startTime: defaultSoirStart, endTime: defaultSoirEnd };

  const handleToggleRestDay = (dayOfWeek: number): void => {
    const isSelected = draftRestDays.includes(dayOfWeek);
    if (isSelected) {
      setDraftRestDays((prev) => prev.filter((i) => i !== dayOfWeek));
      return;
    }
    setDraftRestDays((prev) => [...prev, dayOfWeek].sort((a, b) => a - b));
    // Clear any WORKED fixed shifts on that day to prevent contradictions
    setDraft((prev) => ({
      ...prev,
      shifts: prev.shifts.filter(
        (s) => !(s.dayOfWeek === dayOfWeek && s.status === "WORKED"),
      ),
    }));
    if (editingKey?.startsWith(`${dayOfWeek}|`)) {
      setEditingKey(null);
    }
  };

  const handleCycleSlot = (dayOfWeek: number, service: ServiceType): void => {
    if (draftRestDays.includes(dayOfWeek)) return;
    const key = slotKey(dayOfWeek, service);
    const existing = draftMap.get(key);
    const nextShifts = draft.shifts.filter(
      (s) => !(s.dayOfWeek === dayOfWeek && s.service === service),
    );

    if (!existing) {
      if (!defaultRole) return;
      const times = getDefaultTimes(service);
      nextShifts.push({
        dayOfWeek,
        service,
        roleId: defaultRole.id,
        department: defaultRole.department,
        startTime: times.startTime,
        endTime: times.endTime,
        status: "WORKED",
      });
      setEditingKey(key);
    } else if (existing.status === "WORKED") {
      nextShifts.push({
        ...existing,
        status: "REST",
      });
      setEditingKey(null);
    } else {
      setEditingKey(null);
    }

    setDraft((prev) => ({ ...prev, shifts: nextShifts }));
  };

  const editingShift = editingKey ? (draftMap.get(editingKey) ?? null) : null;

  const updateEditingShift = (patch: Partial<EmployeeFixedShift>): void => {
    if (!editingShift) return;
    setDraft((prev) => ({
      ...prev,
      shifts: prev.shifts.map((s) =>
        s.dayOfWeek === editingShift.dayOfWeek &&
        s.service === editingShift.service
          ? { ...s, ...patch }
          : s,
      ),
    }));
  };

  const handleSave = (): void => {
    onSaveFixedSchedule(employee.id, draft, normalizedDraftRestDays);
  };

  const handleReset = (): void => {
    setDraft({ autoApplyOnAutoSchedule: false, shifts: [] });
    setDraftRestDays([]);
    setEditingKey(null);
  };

  return (
    <div className="rounded-xl border border-border bg-subtle/30 overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-hover/60 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-fg-muted shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-fg-muted shrink-0" />
          )}
          <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-fg">
            Planning fixe &amp; repos
          </span>
          <span className="text-[11px] text-fg-muted">
            ({workedCount} trav. · {restCount + draftRestDays.length} repos)
          </span>
          {draft.autoApplyOnAutoSchedule && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
              Auto
            </span>
          )}
        </div>
        {contradictions.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
            <AlertTriangle className="w-3 h-3" />
            {contradictions.length} alerte{contradictions.length > 1 ? "s" : ""}
          </span>
        )}
      </button>

      {expanded && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-border space-y-3 bg-surface/60">
          {/* Full-day fixed rest days (merged from Profile tab) */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-fg-secondary">
              Jours de repos fixes (journée entière)
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DAYS.map((d) => {
                const isClosed = closedDays.includes(d.index);
                const isSelected = draftRestDays.includes(d.index);
                return (
                  <button
                    type="button"
                    key={d.index}
                    disabled={isClosed}
                    aria-pressed={isSelected}
                    aria-label={`${d.label}${isClosed ? " (fermé)" : isSelected ? " (repos fixe)" : ""}`}
                    title={
                      isClosed
                        ? `${d.label} : établissement fermé`
                        : isSelected
                          ? `${d.label} : repos fixe (cliquer pour retirer)`
                          : `Figer ${d.label} en repos fixe`
                    }
                    onClick={() => handleToggleRestDay(d.index)}
                    className={`w-8 h-8 rounded-full text-[11px] font-semibold border transition-all ${
                      isClosed
                        ? "bg-muted/70 border-border-strong/60 text-slate-400 dark:text-slate-500 cursor-not-allowed"
                        : isSelected
                          ? "bg-blue-100 dark:bg-blue-500/20 border-blue-300 dark:border-blue-500/50 text-blue-700 dark:text-blue-300"
                          : "bg-subtle border-border-strong text-fg hover:border-blue-400 dark:hover:border-blue-500"
                    }`}
                  >
                    {d.short.slice(0, 2)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
            <span className="text-[11px] text-fg-secondary">
              Auto-appliquer lors de l&apos;auto-planning
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.autoApplyOnAutoSchedule}
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  autoApplyOnAutoSchedule: !prev.autoApplyOnAutoSchedule,
                }))
              }
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                draft.autoApplyOnAutoSchedule
                  ? "bg-indigo-600 dark:bg-indigo-500"
                  : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
                  draft.autoApplyOnAutoSchedule
                    ? "translate-x-3.5"
                    : "translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {contradictions.length > 0 && (
            <div className="p-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                {contradictions.length} contradiction
                {contradictions.length > 1 ? "s" : ""} détectée
                {contradictions.length > 1 ? "s" : ""} (jour de repos fixe du
                profil ou poste supprimé).
              </span>
            </div>
          )}

          {/* Compact weekly grid */}
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] border-separate border-spacing-1">
              <thead>
                <tr>
                  <th className="text-left font-medium text-fg-muted w-10" />
                  {DAYS.map((d) => (
                    <th
                      key={d.index}
                      className="text-center font-semibold text-fg-secondary"
                    >
                      {d.short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeServices.map((srv) => (
                  <tr key={srv}>
                    <td className="font-semibold text-fg-muted pr-1">
                      {srv === "MIDI" ? "Midi" : "Soir"}
                    </td>
                    {DAYS.map((d) => {
                      const key = slotKey(d.index, srv);
                      const isFixedRest = draftRestDays.includes(d.index);
                      const entry = draftMap.get(key);
                      const role = entry ? rolesMap[entry.roleId] : undefined;
                      const isSelected = editingKey === key;
                      return (
                        <td key={d.index} className="p-0">
                          <button
                            type="button"
                            disabled={isFixedRest}
                            onClick={() => handleCycleSlot(d.index, srv)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              if (!isFixedRest && entry?.status === "WORKED") {
                                setEditingKey(key);
                              }
                            }}
                            title={
                              isFixedRest
                                ? `${d.label} : jour de repos fixe (journée entière)`
                                : "Cliquer : Vide → Travaillé → Repos → Vide"
                            }
                            className={`w-full h-9 rounded-md border text-[9px] font-semibold px-0.5 transition-colors flex flex-col items-center justify-center leading-tight ${
                              isSelected ? "ring-2 ring-indigo-500" : ""
                            } ${
                              isFixedRest
                                ? "border-blue-300/70 bg-blue-50/80 text-blue-700 dark:bg-blue-500/15 dark:border-blue-500/40 dark:text-blue-300 cursor-not-allowed"
                                : !entry
                                  ? "border-dashed border-border text-fg-muted/60 hover:bg-hover/60"
                                  : entry.status === "REST"
                                    ? "border-slate-400/60 bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    : "border-indigo-400/60 bg-indigo-50 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-200"
                            }`}
                          >
                            {isFixedRest ? (
                              "RF"
                            ) : !entry ? (
                              "—"
                            ) : entry.status === "REST" ? (
                              "Repos"
                            ) : (
                              <>
                                <span className="truncate max-w-full">
                                  {role?.name.slice(0, 5) ?? "?"}
                                </span>
                                <span className="tabular-nums opacity-80">
                                  {entry.startTime.slice(0, 5)}
                                </span>
                              </>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[10px] text-fg-muted">
            Cliquez sur une case pour cycler : Vide → Travaillé → Repos → Vide.
          </p>

          {/* Inline editor for selected WORKED shift */}
          {editingShift && editingShift.status === "WORKED" && (
            <div className="p-2.5 rounded-lg border border-border bg-subtle/60 grid grid-cols-2 gap-2 text-[11px]">
              <label className="col-span-2 flex flex-col gap-0.5">
                <span className="text-[10px] text-fg-muted">Poste</span>
                <select
                  value={editingShift.roleId}
                  onChange={(e) => {
                    const selected = rolesMap[e.target.value];
                    if (selected) {
                      updateEditingShift({
                        roleId: selected.id,
                        department: selected.department,
                      });
                    }
                  }}
                  className="rp-input py-1 text-[11px]"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] text-fg-muted">Début</span>
                <input
                  type="time"
                  value={editingShift.startTime}
                  onChange={(e) =>
                    updateEditingShift({ startTime: e.target.value })
                  }
                  className="rp-input py-1 text-[11px]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] text-fg-muted">Fin</span>
                <input
                  type="time"
                  value={editingShift.endTime}
                  onChange={(e) =>
                    updateEditingShift({ endTime: e.target.value })
                  }
                  className="rp-input py-1 text-[11px]"
                />
              </label>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onCaptureFixedSchedule(employee.id)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-surface text-[11px] font-medium text-fg hover:bg-hover transition-colors"
              >
                <Camera className="w-3 h-3" />
                Capturer semaine
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={
                  draft.shifts.length === 0 && draftRestDays.length === 0
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-surface text-[11px] font-medium text-fg-muted hover:text-fg disabled:opacity-40 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Vider
              </button>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={!isDirty}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-500 disabled:opacity-40 transition-colors"
            >
              <Save className="w-3 h-3" />
              Enregistrer
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-fg-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={lockApplied}
                onChange={(e) => setLockApplied(e.target.checked)}
                className="rounded border-border"
              />
              Épingler à l&apos;application
            </label>
            <button
              type="button"
              onClick={() => onApplyFixedSchedule(employee.id, lockApplied)}
              disabled={
                !savedSchedule || savedSchedule.shifts.length === 0 || isDirty
              }
              title={
                isDirty
                  ? "Enregistrez vos modifications avant d'appliquer"
                  : "Appliquer le planning fixe sur la semaine active"
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 disabled:opacity-40 transition-colors"
            >
              <Play className="w-3 h-3" />
              Appliquer à la semaine
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
