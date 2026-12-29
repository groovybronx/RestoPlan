import {
  AlertTriangle,
  CalendarOff,
  Clock,
  Plus,
  Printer,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { STATUS_META } from "../data/defaults";
import { ABSENCE_TYPE_META } from "../domain/absences";
import type {
  Absence,
  AbsenceType,
  Employee,
  OperationMode,
  PeriodMode,
  RecurringUnavailability,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
} from "../types";
import { DAYS, formatDateISO, formatHours, parseISODate } from "../utils/time";

interface EmployeeDetailDrawerProps {
  employee: Employee | undefined;
  rolesMap: RolesMap;
  periodMode: PeriodMode;
  periodLabel: string;
  periodShifts: Shift[];
  absences: Absence[];
  unavailabilities: RecurringUnavailability[];
  activeServices: ServiceType[];
  analytics: ScheduleAnalytics;
  operationMode: OperationMode;
  onAddAbsence: (absence: Omit<Absence, "id">) => void;
  onDeleteAbsence: (absenceId: string) => void;
  onAddUnavailability: (item: Omit<RecurringUnavailability, "id">) => void;
  onDeleteUnavailability: (id: string) => void;
  onClose: () => void;
  onCopySuccess: () => void;
}

export function EmployeeDetailDrawer({
  employee,
  rolesMap,
  periodMode,
  periodLabel,
  periodShifts,
  absences,
  unavailabilities,
  activeServices,
  analytics,
  operationMode,
  onAddAbsence,
  onDeleteAbsence,
  onAddUnavailability,
  onDeleteUnavailability,
  onClose,
  onCopySuccess,
}: EmployeeDetailDrawerProps) {
  const todayIso = formatDateISO(new Date());
  const [absType, setAbsType] = useState<AbsenceType>("CONGE_PAYE");
  const [absStart, setAbsStart] = useState<string>(todayIso);
  const [absEnd, setAbsEnd] = useState<string>(todayIso);
  const [absNote, setAbsNote] = useState<string>("");

  const [unavDay, setUnavDay] = useState<number>(0);
  const [unavService, setUnavService] = useState<ServiceType>("SOIR");
  const [unavNote, setUnavNote] = useState<string>("");

  if (!employee) return null;

  const empShifts = periodShifts
    .filter((s) => s.employeeId === employee.id)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
    );

  const empAbsences = absences
    .filter((a) => a.employeeId === employee.id)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  const empUnavailabilities = unavailabilities
    .filter((u) => u.employeeId === employee.id)
    .sort(
      (a, b) => a.dayOfWeek - b.dayOfWeek || a.service.localeCompare(b.service),
    );

  const totalH = analytics.employeeHours[employee.id] ?? 0;
  const contractH =
    employee.status === "CONTRACT"
      ? Math.round(
          (employee.weeklyContractHours ?? 0) * analytics.weekFactor * 10,
        ) / 10
      : null;
  const empAlerts = analytics.alerts.filter(
    (a) => a.employeeId === employee.id,
  );
  const sortedSkills = [...employee.skills].sort(
    (a, b) => a.priority - b.priority,
  );

  const handleAbsenceSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (!absStart || !absEnd) return;
    const startDate = absStart <= absEnd ? absStart : absEnd;
    const endDate = absStart <= absEnd ? absEnd : absStart;
    onAddAbsence({
      employeeId: employee.id,
      type: absType,
      startDate,
      endDate,
      note: absNote.trim() || undefined,
    });
    setAbsNote("");
  };

  const handleUnavailabilitySubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const exists = empUnavailabilities.some(
      (u) => u.dayOfWeek === unavDay && u.service === unavService,
    );
    if (exists) return;
    onAddUnavailability({
      employeeId: employee.id,
      dayOfWeek: unavDay,
      service: unavService,
      note: unavNote.trim() || undefined,
    });
    setUnavNote("");
  };

  const handleCopyText = (): void => {
    const lines = [
      `📅 Planning de ${employee.firstName} ${employee.lastName} (${periodLabel})`,
      `Total : ${formatHours(totalH)}${contractH ? ` / ${formatHours(contractH)}` : ""}`,
      "--------------------------------",
    ];
    if (empShifts.length === 0) {
      lines.push("Aucun créneau planifié.");
    } else {
      for (const s of empShifts) {
        const d = parseISODate(s.date).toLocaleDateString("fr-FR", {
          weekday: "short",
          day: "2-digit",
          month: "2-digit",
        });
        const srv =
          s.service === "MIDI"
            ? operationMode === "CONTINU"
              ? "Continu"
              : "Midi"
            : "Soir";
        const role = rolesMap[s.roleId]?.name ?? "";
        const st =
          s.status === "WORKED"
            ? `${s.startTime}-${s.endTime} (${role})`
            : STATUS_META[s.status].label;
        lines.push(`${d} · ${srv} : ${st}`);
      }
    }
    void navigator.clipboard?.writeText(lines.join("\n")).then(onCopySuccess);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-md bg-[#111827] border-l border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white">
                {employee.firstName} {employee.lastName}
              </h3>
              {employee.status === "EXTRA" && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  EXTRA
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 capitalize mt-0.5">
              {periodMode === "WEEK" ? "Semaine" : "Mois"} : {periodLabel}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-[10px] text-slate-400">Planifié</div>
              <div className="text-base font-bold text-white mt-0.5">
                {formatHours(totalH)}
              </div>
            </div>
            <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-[10px] text-slate-400">
                {employee.status === "CONTRACT" ? "Contrat" : "Max sem."}
              </div>
              <div className="text-base font-bold text-slate-300 mt-0.5">
                {formatHours(contractH ?? employee.maxHoursPerWeek)}
              </div>
            </div>
            <div className="bg-[#0B0F19] border border-slate-800 rounded-xl p-3 text-center">
              <div className="text-[10px] text-slate-400">Repos (sem.)</div>
              <div className="text-base font-bold text-emerald-300 mt-0.5">
                {analytics.employeeRestDays[employee.id] ?? 0}j
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Polyvalence & Plafonds
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sortedSkills.map((sk, idx) => {
                const r = rolesMap[sk.roleId];
                if (!r) return null;
                return (
                  <span
                    key={sk.roleId}
                    className="text-[11px] px-2 py-0.5 rounded-lg font-medium"
                    style={{
                      backgroundColor: `${r.color}1F`,
                      color: r.color,
                      border: `1px solid ${r.color}45`,
                    }}
                  >
                    #{idx + 1} {r.name}
                  </span>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-400">
              Max jour :{" "}
              <strong className="text-slate-200">
                {employee.maxHoursPerDay}h
              </strong>{" "}
              · Max semaine :{" "}
              <strong className="text-slate-200">
                {employee.maxHoursPerWeek}h
              </strong>
            </p>
          </div>

          {empAlerts.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                Alertes actives ({empAlerts.length})
              </div>
              {empAlerts.map((a) => (
                <div
                  key={a.id}
                  className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${
                    a.severity === "ERROR"
                      ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
                      : "bg-amber-500/10 border-amber-500/30 text-amber-200"
                  }`}
                >
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      a.severity === "ERROR"
                        ? "text-rose-400"
                        : "text-amber-400"
                    }`}
                  />
                  <span>{a.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Absences & Congés */}
          <div className="space-y-2.5 bg-[#0B0F19] border border-slate-800 rounded-xl p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              <CalendarOff className="w-3.5 h-3.5" />
              Absences & Congés ({empAbsences.length})
            </div>

            {empAbsences.length > 0 && (
              <div className="space-y-1.5">
                {empAbsences.map((a) => {
                  const meta = ABSENCE_TYPE_META[a.type];
                  return (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#111827] border border-slate-800 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${meta.badge}`}
                          >
                            {meta.short}
                          </span>
                          <span className="text-slate-200 font-medium truncate">
                            {a.startDate} → {a.endDate}
                          </span>
                        </div>
                        {a.note && (
                          <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                            {a.note}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteAbsence(a.id)}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                        title="Supprimer l'absence"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleAbsenceSubmit} className="space-y-2 pt-1">
              <select
                value={absType}
                onChange={(e) => setAbsType(e.target.value as AbsenceType)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-xs text-white"
              >
                <option value="CONGE_PAYE">Congés payés (CP)</option>
                <option value="MALADIE">Arrêt maladie (AM)</option>
                <option value="REPOS_EXC">Repos exceptionnel (RE)</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={absStart}
                  onChange={(e) => setAbsStart(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-[11px] text-white"
                />
                <input
                  type="date"
                  required
                  value={absEnd}
                  onChange={(e) => setAbsEnd(e.target.value)}
                  className="px-2 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-[11px] text-white"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Note optionnelle..."
                  value={absNote}
                  onChange={(e) => setAbsNote(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-[11px] text-white placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter
                </button>
              </div>
            </form>
          </div>

          {/* Indisponibilités récurrentes */}
          <div className="space-y-2.5 bg-[#0B0F19] border border-slate-800 rounded-xl p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              Indisponibilités récurrentes ({empUnavailabilities.length})
            </div>

            {empUnavailabilities.length > 0 && (
              <div className="space-y-1.5">
                {empUnavailabilities.map((u) => {
                  const dayLabel =
                    DAYS[u.dayOfWeek]?.label ?? `J${u.dayOfWeek}`;
                  const srvLabel =
                    u.service === "MIDI"
                      ? operationMode === "CONTINU"
                        ? "Continu"
                        : "Midi"
                      : "Soir";
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-800 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="text-slate-200 font-medium">
                          {dayLabel} · {srvLabel}
                        </span>
                        {u.note && (
                          <span className="text-[10px] text-slate-400 ml-1.5">
                            — {u.note}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteUnavailability(u.id)}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                        title="Supprimer l'indisponibilité"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <form
              onSubmit={handleUnavailabilitySubmit}
              className="space-y-2 pt-1"
            >
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={unavDay}
                  onChange={(e) => setUnavDay(Number(e.target.value))}
                  className="px-2 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-xs text-white"
                >
                  {DAYS.map((d) => (
                    <option key={d.index} value={d.index}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <select
                  value={unavService}
                  onChange={(e) =>
                    setUnavService(e.target.value as ServiceType)
                  }
                  className="px-2 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-xs text-white"
                >
                  {activeServices.map((srv) => (
                    <option key={srv} value={srv}>
                      {srv === "MIDI"
                        ? operationMode === "CONTINU"
                          ? "Continu"
                          : "Midi"
                        : "Soir"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Motif optionnel (ex: cours)"
                  value={unavNote}
                  onChange={(e) => setUnavNote(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-[11px] text-white placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter
                </button>
              </div>
            </form>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Mini-planning ({empShifts.length} créneaux)
            </div>
            <div className="space-y-1.5">
              {empShifts.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#0B0F19] border border-slate-800 text-xs text-slate-500 text-center">
                  Aucun créneau sur cette période.
                </div>
              ) : (
                empShifts.map((s) => {
                  const r = rolesMap[s.roleId];
                  const d = parseISODate(s.date).toLocaleDateString("fr-FR", {
                    weekday: "short",
                    day: "2-digit",
                    month: "2-digit",
                  });
                  const srv =
                    s.service === "MIDI"
                      ? operationMode === "CONTINU"
                        ? "Continu"
                        : "Midi"
                      : "Soir";
                  const isWorked = s.status === "WORKED";
                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white capitalize min-w-[78px]">
                          {d}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {srv}
                        </span>
                      </div>
                      {isWorked ? (
                        <div className="flex items-center gap-2">
                          <span
                            className="text-[10px] font-semibold px-2 py-0.5 rounded"
                            style={{
                              backgroundColor: `${r?.color ?? "#64748B"}25`,
                              color: r?.color ?? "#fff",
                            }}
                          >
                            {r?.name}
                          </span>
                          <span className="text-slate-300 font-medium">
                            {s.startTime}–{s.endTime}
                          </span>
                        </div>
                      ) : (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${STATUS_META[s.status].badge}`}
                        >
                          {STATUS_META[s.status].label}
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-800 flex items-center gap-2 bg-[#0B0F19]">
          <button
            onClick={handleCopyText}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            <Share2 className="w-4 h-4" />
            Copier le planning (texte)
          </button>
          <button
            onClick={() => window.print()}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
            title="Imprimer"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
