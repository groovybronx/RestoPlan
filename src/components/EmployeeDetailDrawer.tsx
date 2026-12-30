import { Modal } from "./Modal";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarOff,
  Clock,
  Plus,
  Printer,
  Share2,
  Trash2,
  UserCog,
  X,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { STATUS_META } from "../data/defaults";
import { ABSENCE_TYPE_META } from "../domain/absences";
import type {
  Absence,
  AbsenceType,
  Employee,
  EmployeeDraft,
  EmployeeDrawerTab,
  OperationMode,
  PeriodMode,
  RecurringUnavailability,
  Role,
  RolesMap,
  ScheduleAnalytics,
  ServiceType,
  Shift,
} from "../types";
import { DAYS, formatDateISO, formatHours, parseISODate } from "../utils/time";

interface EmployeeDetailDrawerProps {
  mode: "create" | "view";
  initialTab?: EmployeeDrawerTab;
  employee?: Employee;
  initialDraft?: EmployeeDraft;
  roles: Role[];
  rolesMap: RolesMap;
  periodMode: PeriodMode;
  periodLabel: string;
  periodShifts: Shift[];
  absences: Absence[];
  unavailabilities: RecurringUnavailability[];
  activeServices: ServiceType[];
  analytics: ScheduleAnalytics;
  operationMode: OperationMode;
  onSaveEmployee: (employee: EmployeeDraft) => void;
  onAddAbsence: (absence: Omit<Absence, "id">) => void;
  onDeleteAbsence: (absenceId: string) => void;
  onAddUnavailability: (item: Omit<RecurringUnavailability, "id">) => void;
  onDeleteUnavailability: (id: string) => void;
  onClose: () => void;
  onCopySuccess: () => void;
}

function buildDraftFromEmployee(
  employee: Employee | undefined,
  initialDraft: EmployeeDraft | undefined,
  roles: Role[],
): EmployeeDraft {
  if (initialDraft) {
    return {
      ...initialDraft,
      skills: initialDraft.skills.map((s) => ({ ...s })),
    };
  }
  if (employee) {
    return {
      ...employee,
      skills: employee.skills.map((s) => ({ ...s })),
    };
  }
  return {
    firstName: "",
    lastName: "",
    status: "CONTRACT",
    weeklyContractHours: 35,
    maxHoursPerDay: 10,
    maxHoursPerWeek: 48,
    skills: roles[0] ? [{ roleId: roles[0].id, priority: 1 }] : [],
  };
}

export function EmployeeDetailDrawer({
  mode,
  initialTab = "overview",
  employee,
  initialDraft,
  roles,
  rolesMap,
  periodMode,
  periodLabel,
  periodShifts,
  absences,
  unavailabilities,
  activeServices,
  analytics,
  operationMode,
  onSaveEmployee,
  onAddAbsence,
  onDeleteAbsence,
  onAddUnavailability,
  onDeleteUnavailability,
  onClose,
  onCopySuccess,
}: EmployeeDetailDrawerProps) {
  const isCreate = mode === "create";
  const [activeTab, setActiveTab] = useState<EmployeeDrawerTab>(
    isCreate ? "profile" : initialTab,
  );

  // Profile form state (resynced if employee record updates while mounted)
  const [syncedEmployee, setSyncedEmployee] = useState<Employee | undefined>(
    employee,
  );
  const [form, setForm] = useState<EmployeeDraft>(() =>
    buildDraftFromEmployee(employee, initialDraft, roles),
  );
  if (employee !== syncedEmployee) {
    setSyncedEmployee(employee);
    setForm(buildDraftFromEmployee(employee, initialDraft, roles));
  }

  // Absence form state
  const todayIso = formatDateISO(new Date());
  const [absType, setAbsType] = useState<AbsenceType>("CONGE_PAYE");
  const [absStart, setAbsStart] = useState<string>(todayIso);
  const [absEnd, setAbsEnd] = useState<string>(todayIso);
  const [absNote, setAbsNote] = useState<string>("");

  // Recurring unavailability form state
  const [unavDay, setUnavDay] = useState<number>(0);
  const [unavService, setUnavService] = useState<ServiceType>("SOIR");
  const [unavNote, setUnavNote] = useState<string>("");

  if (!isCreate && !employee) return null;

  const sortedFormSkills = [...form.skills].sort(
    (a, b) => a.priority - b.priority,
  );

  const toggleSkill = (roleId: string): void => {
    const exists = sortedFormSkills.some((s) => s.roleId === roleId);
    const next = exists
      ? sortedFormSkills
          .filter((s) => s.roleId !== roleId)
          .map((s, idx) => ({ ...s, priority: idx + 1 }))
      : [
          ...sortedFormSkills,
          { roleId, priority: sortedFormSkills.length + 1 },
        ];
    setForm({ ...form, skills: next });
  };

  const moveSkill = (index: number, direction: -1 | 1): void => {
    const target = index + direction;
    if (target < 0 || target >= sortedFormSkills.length) return;
    const copy = [...sortedFormSkills];
    const temp = copy[index];
    copy[index] = copy[target];
    copy[target] = temp;
    setForm({
      ...form,
      skills: copy.map((s, idx) => ({ ...s, priority: idx + 1 })),
    });
  };

  const handleProfileSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      sortedFormSkills.length === 0
    ) {
      return;
    }
    onSaveEmployee({
      ...form,
      weeklyContractHours:
        form.status === "EXTRA" ? null : Number(form.weeklyContractHours) || 35,
      maxHoursPerDay: Number(form.maxHoursPerDay) || 10,
      maxHoursPerWeek: Number(form.maxHoursPerWeek) || 48,
      skills: sortedFormSkills,
    });
  };

  const empShifts = employee
    ? periodShifts
        .filter((s) => s.employeeId === employee.id)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
        )
    : [];

  const empAbsences = employee
    ? absences
        .filter((a) => a.employeeId === employee.id)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
    : [];

  const empUnavailabilities = employee
    ? unavailabilities
        .filter((u) => u.employeeId === employee.id)
        .sort(
          (a, b) =>
            a.dayOfWeek - b.dayOfWeek || a.service.localeCompare(b.service),
        )
    : [];

  const totalH = employee ? (analytics.employeeHours[employee.id] ?? 0) : 0;
  const contractH =
    employee && employee.status === "CONTRACT"
      ? Math.round(
          (employee.weeklyContractHours ?? 0) * analytics.weekFactor * 10,
        ) / 10
      : null;
  const empAlerts = employee
    ? analytics.alerts.filter((a) => a.employeeId === employee.id)
    : [];
  const sortedViewSkills = employee
    ? [...employee.skills].sort((a, b) => a.priority - b.priority)
    : [];

  const handleAbsenceSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (!employee || !absStart || !absEnd) return;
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
    if (!employee) return;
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
    if (!employee) return;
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
    void navigator.clipboard
      ?.writeText(lines.join("\n"))
      .then(onCopySuccess)
      .catch((error: unknown) => {
        console.error("Failed to copy planning to clipboard:", error);
      });
  };

  const absenceBadgeCount = empAbsences.length + empUnavailabilities.length;

  return (
    <Modal onClose={onClose} titleId="employee-drawer-title" variant="drawer">
      <div className="w-full max-w-lg bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <h3
                id="employee-drawer-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                {isCreate
                  ? "Nouvel équipier / Extra"
                  : `${employee?.firstName ?? ""} ${employee?.lastName ?? ""}`}
              </h3>
              {!isCreate && employee?.status === "EXTRA" && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                  EXTRA
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 capitalize mt-0.5">
              {isCreate
                ? "Créez la fiche, les postes et les plafonds horaires"
                : `${periodMode === "WEEK" ? "Semaine" : "Mois"} : ${periodLabel}`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs (view/edit mode only) */}
        {!isCreate && (
          <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 bg-slate-50 dark:bg-[#0B0F19]/40">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === "overview"
                  ? "border-indigo-500 text-slate-900 dark:text-white"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Planning
              {empAlerts.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-rose-500/20 text-rose-800 dark:text-rose-300">
                  {empAlerts.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === "profile"
                  ? "border-indigo-500 text-slate-900 dark:text-white"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              Profil & Postes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("absences")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === "absences"
                  ? "border-indigo-500 text-slate-900 dark:text-white"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <CalendarOff className="w-3.5 h-3.5" />
              Absences & Indispos
              {absenceBadgeCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-sky-500/20 text-sky-800 dark:text-sky-300">
                  {absenceBadgeCount}
                </span>
              )}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Tab 1: Overview / Mini-schedule */}
          {!isCreate && activeTab === "overview" && employee && (
            <>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-center">
                  <div className="text-[10px] text-slate-600 dark:text-slate-400">
                    Planifié
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {formatHours(totalH)}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-center">
                  <div className="text-[10px] text-slate-600 dark:text-slate-400">
                    {employee.status === "CONTRACT" ? "Contrat" : "Max sem."}
                  </div>
                  <div className="text-base font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                    {formatHours(contractH ?? employee.maxHoursPerWeek)}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-center">
                  <div className="text-[10px] text-slate-600 dark:text-slate-400">
                    Repos (sem.)
                  </div>
                  <div className="text-base font-bold text-emerald-800 dark:text-emerald-300 mt-0.5">
                    {analytics.employeeRestDays[employee.id] ?? 0}j
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Polyvalence & Plafonds
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("profile")}
                    className="text-[11px] font-medium text-indigo-400 hover:text-indigo-800 dark:text-indigo-300"
                  >
                    Modifier le profil →
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sortedViewSkills.map((sk, idx) => {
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
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Max jour :{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {employee.maxHoursPerDay}h
                  </strong>{" "}
                  · Max semaine :{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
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
                          ? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
                          : "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200"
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

              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Mini-planning ({empShifts.length} créneaux)
                </div>
                <div className="space-y-1.5">
                  {empShifts.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 text-center">
                      Aucun créneau sur cette période.
                    </div>
                  ) : (
                    empShifts.map((s) => {
                      const r = rolesMap[s.roleId];
                      const d = parseISODate(s.date).toLocaleDateString(
                        "fr-FR",
                        {
                          weekday: "short",
                          day: "2-digit",
                          month: "2-digit",
                        },
                      );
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
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white capitalize min-w-[78px]">
                              {d}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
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
                              <span className="text-slate-600 dark:text-slate-300 font-medium">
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
            </>
          )}

          {/* Tab 2: Profile & Skills (also used in create mode) */}
          {(isCreate || activeTab === "profile") && (
            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Prénom
                  </label>
                  <input
                    required
                    type="text"
                    value={form.firstName}
                    onChange={(e) =>
                      setForm({ ...form, firstName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    Nom
                  </label>
                  <input
                    required
                    type="text"
                    value={form.lastName}
                    onChange={(e) =>
                      setForm({ ...form, lastName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                  Statut
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        status: "CONTRACT",
                        weeklyContractHours: form.weeklyContractHours ?? 35,
                      })
                    }
                    className={`py-2 rounded-xl border text-xs font-semibold ${
                      form.status === "CONTRACT"
                        ? "bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300"
                        : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    Sous contrat (CDI / CDD)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        status: "EXTRA",
                        weeklyContractHours: null,
                      })
                    }
                    className={`py-2 rounded-xl border text-xs font-semibold ${
                      form.status === "EXTRA"
                        ? "bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300"
                        : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    EXTRA (sans contrat)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {form.status === "CONTRACT" && (
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Contrat / sem.
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={form.weeklyContractHours ?? 35}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          weeklyContractHours: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                    Max / jour (h)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="16"
                    value={form.maxHoursPerDay}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxHoursPerDay: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                    Max / sem. (h)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="70"
                    value={form.maxHoursPerWeek}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxHoursPerWeek: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-2">
                  Postes maîtrisés (cliquez pour ajouter/retirer)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {roles.map((r) => {
                    const active = sortedFormSkills.some(
                      (s) => s.roleId === r.id,
                    );
                    return (
                      <button
                        type="button"
                        key={r.id}
                        onClick={() => toggleSkill(r.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                          active
                            ? "text-slate-900 dark:text-white"
                            : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: `${r.color}30`,
                                borderColor: r.color,
                                color: r.color,
                              }
                            : undefined
                        }
                      >
                        {r.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {sortedFormSkills.length > 0 && (
                <div className="bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Ordre de priorité (utilisé lors de l'auto-planification)
                  </div>
                  {sortedFormSkills.map((sk, idx) => {
                    const r = rolesMap[sk.roleId];
                    if (!r) return null;
                    return (
                      <div
                        key={sk.roleId}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-indigo-400">
                            #{idx + 1}
                          </span>
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: r.color }}
                          />
                          <span className="text-slate-900 dark:text-white font-medium">
                            {r.name}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            ({r.department})
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveSkill(idx, -1)}
                            aria-label={`Monter la priorité de ${r.name}`}
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 disabled:opacity-30"
                            title="Monter"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sortedFormSkills.length - 1}
                            onClick={() => moveSkill(idx, 1)}
                            aria-label={`Descendre la priorité de ${r.name}`}
                            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 disabled:opacity-30"
                            title="Descendre"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {sortedFormSkills.length === 0 && (
                <p className="text-xs text-rose-400">
                  Sélectionnez au moins un poste maîtrisé.
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={sortedFormSkills.length === 0}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40"
                >
                  {isCreate ? "Créer l'équipier" : "Enregistrer la fiche"}
                </button>
              </div>
            </form>
          )}

          {/* Tab 3: Absences & Recurring Unavailabilities */}
          {!isCreate && activeTab === "absences" && employee && (
            <>
              <div className="space-y-2.5 bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300">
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
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${meta.badge}`}
                              >
                                {meta.short}
                              </span>
                              <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                                {a.startDate} → {a.endDate}
                              </span>
                            </div>
                            {a.note && (
                              <p className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                                {a.note}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteAbsence(a.id)}
                            aria-label="Supprimer l'absence"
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
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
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
                      className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                    />
                    <input
                      type="date"
                      required
                      value={absEnd}
                      onChange={(e) => setAbsEnd(e.target.value)}
                      className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Note optionnelle..."
                      value={absNote}
                      onChange={(e) => setAbsNote(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white placeholder:text-slate-500"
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

              <div className="space-y-2.5 bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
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
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="text-slate-800 dark:text-slate-200 font-medium">
                              {dayLabel} · {srvLabel}
                            </span>
                            {u.note && (
                              <span className="text-[10px] text-slate-600 dark:text-slate-400 ml-1.5">
                                — {u.note}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteUnavailability(u.id)}
                            aria-label="Supprimer l'indisponibilité"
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
                      className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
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
                      className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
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
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-[11px] text-slate-900 dark:text-white placeholder:text-slate-500"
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
            </>
          )}
        </div>

        {/* Footer actions (overview mode) */}
        {!isCreate && activeTab === "overview" && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50 dark:bg-[#0B0F19]">
            <button
              onClick={handleCopyText}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              <Share2 className="w-4 h-4" />
              Copier le planning (texte)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Imprimer le planning"
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold"
              title="Imprimer"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
