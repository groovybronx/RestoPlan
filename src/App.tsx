import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  DatabaseBackup,
  Download,
  Info,
  Layers,
  Printer,
  RotateCcw,
  Settings as SettingsIcon,
  Sparkles,
  User,
  UserPlus,
  Users,
  Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { AlertsDrawer } from "./components/AlertsDrawer";
import { EmployeeDetailDrawer } from "./components/EmployeeDetailDrawer";
import { ImportExportModal } from "./components/ImportExportModal";
import { MonthOverviewView } from "./components/MonthOverviewView";
import { OnboardingWizard } from "./components/OnboardingWizard";
import { PlanningByEmployeeView } from "./components/PlanningByEmployeeView";
import { PlanningByRoleView } from "./components/PlanningByRoleView";
import { QuickAssignModal } from "./components/QuickAssignModal";
import { SettingsView } from "./components/SettingsView";
import { ShiftModal } from "./components/ShiftModal";
import { StatsView } from "./components/StatsView";
import { TeamView } from "./components/TeamView";
import { computeAnalytics } from "./domain/analytics";
import {
  autoPlanWeek,
  copyPreviousWeekShifts,
  fillGapsWithExtras,
} from "./domain/scheduler";
import { useRestoPlanDb } from "./hooks/useRestoPlanDb";
import type {
  Absence,
  ActiveTab,
  Employee,
  EmployeeDraft,
  EmployeeDrawerState,
  HalfDayConfig,
  PeriodMode,
  PlanningMode,
  QuickAssignModalState,
  RecurringUnavailability,
  RolesMap,
  ServiceType,
  Settings,
  Shift,
  ShiftInput,
  ShiftModalState,
  ToastState,
  ToastType,
} from "./types";
import {
  DAYS,
  formatDateISO,
  generateId,
  getDayOfWeekIndex,
  getISOWeekKey,
  getMonthCalendarWeeks,
  getMonthDates,
  getMondayOfWeek,
  getWeekDates,
  parseISODate,
} from "./utils/time";

const NAV_TABS: Array<{ id: ActiveTab; label: string; icon: LucideIcon }> = [
  { id: "planning", label: "Planning", icon: Calendar },
  { id: "team", label: "Équipe", icon: Users },
  { id: "stats", label: "Stats", icon: BarChart3 },
  { id: "settings", label: "Paramètres", icon: SettingsIcon },
];

export default function App() {
  const {
    db,
    setDb,
    isHydrated,
    needsOnboarding,
    snapshots,
    saveSnapshotNow,
    restoreSnapshot,
    removeSnapshot,
    importDatabase,
    completeOnboarding,
    loadDemoDatabase,
    resetToOnboarding,
  } = useRestoPlanDb();
  const [activeTab, setActiveTab] = useState<ActiveTab>("planning");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("WEEK");
  const [planningMode, setPlanningMode] = useState<PlanningMode>("EMPLOYEE");
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  const [toast, setToast] = useState<ToastState | null>(null);
  const [showAlertsDrawer, setShowAlertsDrawer] = useState<boolean>(false);
  const [showImportExportModal, setShowImportExportModal] =
    useState<boolean>(false);

  const [shiftModal, setShiftModal] = useState<ShiftModalState | null>(null);
  const [quickAssignModal, setQuickAssignModal] =
    useState<QuickAssignModalState | null>(null);
  const [employeeDrawer, setEmployeeDrawer] =
    useState<EmployeeDrawerState | null>(null);

  const showToast = useCallback(
    (message: string, type: ToastType = "success"): void => {
      setToast({ message, type });
      setTimeout(() => setToast(null), 3200);
    },
    [],
  );

  const rolesMap = useMemo<RolesMap>(() => {
    const map: RolesMap = {};
    for (const r of db.roles) {
      map[r.id] = r;
    }
    return map;
  }, [db.roles]);

  const salleRoles = useMemo(
    () =>
      db.roles
        .filter((r) => r.department === "SALLE")
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [db.roles],
  );

  const cuisineRoles = useMemo(
    () =>
      db.roles
        .filter((r) => r.department === "CUISINE")
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [db.roles],
  );

  const activeServices = useMemo<ServiceType[]>(
    () =>
      db.settings.operationMode === "CONTINU" ? ["MIDI"] : ["MIDI", "SOIR"],
    [db.settings.operationMode],
  );

  const getHalfDayConfig = useCallback(
    (dayOfWeek: number, service: ServiceType): HalfDayConfig =>
      db.settings.scheduleConfig.find(
        (c) => c.dayOfWeek === dayOfWeek && c.service === service,
      ) ?? {
        dayOfWeek,
        service,
        isOpen: true,
        startTime:
          service === "MIDI"
            ? db.settings.defaultMidiStart
            : db.settings.defaultSoirStart,
        endTime:
          service === "MIDI"
            ? db.settings.defaultMidiEnd
            : db.settings.defaultSoirEnd,
        requiredHeadcount: {},
      },
    [db.settings],
  );

  const activeMonday = useMemo(
    () => getMondayOfWeek(currentDate),
    [currentDate],
  );
  const weekDates = useMemo(() => getWeekDates(activeMonday), [activeMonday]);
  const monthWeeks = useMemo(
    () =>
      getMonthCalendarWeeks(currentDate.getFullYear(), currentDate.getMonth()),
    [currentDate],
  );

  const periodDates = useMemo(
    () =>
      periodMode === "WEEK"
        ? weekDates
        : getMonthDates(currentDate.getFullYear(), currentDate.getMonth()),
    [periodMode, weekDates, currentDate],
  );

  const weekShifts = useMemo(() => {
    const wSet = new Set(weekDates.map((d) => d.iso));
    return db.shifts.filter((s) => wSet.has(s.date));
  }, [db.shifts, weekDates]);

  const periodShifts = useMemo(() => {
    const pSet = new Set(periodDates.map((d) => d.iso));
    return db.shifts.filter((s) => pSet.has(s.date));
  }, [db.shifts, periodDates]);

  const { salleEmployees, cuisineEmployees } = useMemo(() => {
    const salle: Employee[] = [];
    const cuisine: Employee[] = [];
    for (const emp of db.employees) {
      if (!emp.active) continue;
      const sortedSkills = [...emp.skills].sort(
        (a, b) => a.priority - b.priority,
      );
      const primaryRole = sortedSkills[0]
        ? rolesMap[sortedSkills[0].roleId]
        : undefined;
      if (primaryRole?.department === "CUISINE") cuisine.push(emp);
      else salle.push(emp);
    }
    const sortFn = (a: Employee, b: Employee): number => {
      if (a.status !== b.status) return a.status === "CONTRACT" ? -1 : 1;
      return `${a.firstName} ${a.lastName}`.localeCompare(
        `${b.firstName} ${b.lastName}`,
      );
    };
    return {
      salleEmployees: salle.sort(sortFn),
      cuisineEmployees: cuisine.sort(sortFn),
    };
  }, [db.employees, rolesMap]);

  const analytics = useMemo(
    () =>
      computeAnalytics({
        db,
        periodMode,
        periodDates,
        periodShifts,
        weekDates,
        weekShifts,
        activeServices,
        getHalfDayConfig,
      }),
    [
      db,
      periodMode,
      periodDates,
      periodShifts,
      weekDates,
      weekShifts,
      activeServices,
      getHalfDayConfig,
    ],
  );

  const handleNavigate = (direction: -1 | 1): void => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (periodMode === "WEEK") next.setDate(next.getDate() + direction * 7);
      else next.setMonth(next.getMonth() + direction);
      return next;
    });
  };

  const handleCopyPreviousWeek = (): void => {
    const result = copyPreviousWeekShifts(db, activeMonday, weekDates);
    if (result.copiedCount === 0) {
      showToast("Aucun créneau trouvé sur la semaine précédente.", "info");
      return;
    }
    setDb((prev) => ({ ...prev, shifts: result.shifts }));
    showToast(
      `${result.copiedCount} créneaux copiés depuis la semaine précédente.`,
    );
  };

  const handleSaveShift = (shiftData: ShiftInput): void => {
    setDb((prev) => {
      const existingIdx = prev.shifts.findIndex(
        (s) =>
          s.employeeId === shiftData.employeeId &&
          s.date === shiftData.date &&
          s.service === shiftData.service,
      );
      const newShifts = [...prev.shifts];
      const wk = getISOWeekKey(parseISODate(shiftData.date));
      if (existingIdx >= 0) {
        newShifts[existingIdx] = {
          ...newShifts[existingIdx],
          ...shiftData,
          weekKey: wk,
        };
      } else {
        newShifts.push({ id: generateId("sh"), weekKey: wk, ...shiftData });
      }
      return { ...prev, shifts: newShifts };
    });
    setShiftModal(null);
    showToast("Créneau enregistré.");
  };

  const handleDeleteShift = (
    employeeId: string,
    dateIso: string,
    service: ServiceType,
  ): void => {
    setDb((prev) => ({
      ...prev,
      shifts: prev.shifts.filter(
        (s) =>
          !(
            s.employeeId === employeeId &&
            s.date === dateIso &&
            s.service === service
          ),
      ),
    }));
    setShiftModal(null);
    showToast("Créneau supprimé.", "info");
  };

  const handleFillGapsWithExtras = (): void => {
    const result = fillGapsWithExtras(
      db,
      activeMonday,
      weekDates,
      activeServices,
      getHalfDayConfig,
    );
    if (!result.hasExtras) {
      showToast("Aucun équipier EXTRA disponible.", "error");
      return;
    }
    setDb((prev) => ({ ...prev, shifts: result.shifts }));
    if (result.addedCount > 0) {
      showToast(
        `${result.addedCount} créneau${result.addedCount > 1 ? "x" : ""} comblé${result.addedCount > 1 ? "s" : ""} par les Extras.`,
      );
    } else {
      showToast("Aucun manque comblable avec les Extras disponibles.", "info");
    }
  };

  const handleAutoPlanWeek = (): void => {
    void saveSnapshotNow("Sauvegarde auto avant auto-planification");
    const newShifts = autoPlanWeek(
      db,
      activeMonday,
      weekDates,
      activeServices,
      getHalfDayConfig,
    );
    setDb((prev) => ({ ...prev, shifts: newShifts }));
    showToast("Semaine auto-planifiée (Contrats prioritaires puis Extras).");
  };

  const handleShiftDrop = (
    shift: Shift,
    targetEmployeeId: string,
    targetDateIso: string,
    targetService: ServiceType,
    isCopy: boolean,
  ): void => {
    const targetDate = parseISODate(targetDateIso);
    const weekKey = getISOWeekKey(targetDate);
    const serviceChanged = shift.service !== targetService;
    const targetConfig = serviceChanged
      ? getHalfDayConfig(getDayOfWeekIndex(targetDate), targetService)
      : null;
    const updatedHours = targetConfig
      ? { startTime: targetConfig.startTime, endTime: targetConfig.endTime }
      : {};

    setDb((prev) => {
      if (isCopy) {
        const clone: Shift = {
          ...shift,
          id: generateId("sh_cpy"),
          weekKey,
          employeeId: targetEmployeeId,
          date: targetDateIso,
          service: targetService,
          ...updatedHours,
        };
        return { ...prev, shifts: [...prev.shifts, clone] };
      }
      return {
        ...prev,
        shifts: prev.shifts.map((s) =>
          s.id === shift.id
            ? {
                ...s,
                weekKey,
                employeeId: targetEmployeeId,
                date: targetDateIso,
                service: targetService,
                ...updatedHours,
              }
            : s,
        ),
      };
    });
    showToast(isCopy ? "Créneau copié." : "Créneau déplacé.");
  };

  const handleAddAbsence = (absence: Omit<Absence, "id">): void => {
    const created: Absence = { ...absence, id: generateId("abs") };
    setDb((prev) => ({ ...prev, absences: [...prev.absences, created] }));
    showToast("Absence enregistrée.");
  };

  const handleDeleteAbsence = (absenceId: string): void => {
    setDb((prev) => ({
      ...prev,
      absences: prev.absences.filter((a) => a.id !== absenceId),
    }));
    showToast("Absence supprimée.", "info");
  };

  const handleAddUnavailability = (
    item: Omit<RecurringUnavailability, "id">,
  ): void => {
    const created: RecurringUnavailability = {
      ...item,
      id: generateId("unav"),
    };
    setDb((prev) => ({
      ...prev,
      unavailabilities: [...prev.unavailabilities, created],
    }));
    showToast("Indisponibilité récurrente ajoutée.");
  };

  const handleDeleteUnavailability = (id: string): void => {
    setDb((prev) => ({
      ...prev,
      unavailabilities: prev.unavailabilities.filter((u) => u.id !== id),
    }));
    showToast("Indisponibilité supprimée.", "info");
  };

  const handleSaveEmployee = (empData: EmployeeDraft): void => {
    setDb((prev) => {
      if (empData.id) {
        return {
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === empData.id
              ? { ...e, ...empData, id: e.id, active: e.active }
              : e,
          ),
        };
      }
      const created: Employee = {
        ...empData,
        id: generateId(empData.status === "EXTRA" ? "ext" : "emp"),
        active: true,
      };
      return { ...prev, employees: [...prev.employees, created] };
    });
    setEmployeeDrawer(null);
    showToast(
      empData.id ? "Fiche équipier mise à jour." : "Nouvel équipier ajouté.",
    );
  };

  const handleDeleteEmployee = (empId: string): void => {
    setDb((prev) => ({
      ...prev,
      employees: prev.employees.filter((e) => e.id !== empId),
      shifts: prev.shifts.filter((s) => s.employeeId !== empId),
      absences: prev.absences.filter((a) => a.employeeId !== empId),
      unavailabilities: prev.unavailabilities.filter(
        (u) => u.employeeId !== empId,
      ),
    }));
    showToast("Équipier supprimé.", "info");
  };

  const updateSettings = (patch: Partial<Settings>): void => {
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const updateHalfDayConfig = (
    dayOfWeek: number,
    service: ServiceType,
    patch: Partial<HalfDayConfig>,
  ): void => {
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        scheduleConfig: prev.settings.scheduleConfig.map((c) =>
          c.dayOfWeek === dayOfWeek && c.service === service
            ? { ...c, ...patch }
            : c,
        ),
      },
    }));
  };

  const updateHeadcount = (
    dayOfWeek: number,
    service: ServiceType,
    roleId: string,
    value: string,
  ): void => {
    const num = Math.max(0, Math.min(20, Number(value) || 0));
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        scheduleConfig: prev.settings.scheduleConfig.map((c) =>
          c.dayOfWeek === dayOfWeek && c.service === service
            ? {
                ...c,
                requiredHeadcount: { ...c.requiredHeadcount, [roleId]: num },
              }
            : c,
        ),
      },
    }));
  };

  const handleExportJSON = (): void => {
    const blob = new Blob([JSON.stringify(db, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `restoplan-export-${formatDateISO(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Export JSON téléchargé.");
  };

  const handleResetDemo = (): void => {
    void resetToOnboarding().then(() => {
      showToast(
        "Assistant de configuration réouvert (snapshot de secours créé).",
        "info",
      );
    });
  };

  const periodLabel = useMemo(() => {
    if (periodMode === "WEEK") {
      const start = weekDates[0].date.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
      });
      const end = weekDates[6].date.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      return `${start} — ${end}`;
    }
    return currentDate.toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric",
    });
  }, [periodMode, weekDates, currentDate]);

  if (!isHydrated) {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-slate-300 flex items-center justify-center text-sm">
        Chargement de RestoPlan...
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <OnboardingWizard
        onComplete={async (initialDb) => {
          await completeOnboarding(initialDb);
          showToast("Restaurant configuré. Bon planning !");
        }}
        onLoadDemo={async () => {
          await loadDemoDatabase();
          showToast("Données de démonstration chargées.", "info");
        }}
        onImportJson={async (incoming) => {
          await importDatabase(incoming, "replace");
          showToast("Base importée avec succès.");
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 font-sans selection:bg-indigo-500/30">
      {/* Studio header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md no-print">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Utensils className="w-5 h-5 text-white" />
            </div>
            <div className="hidden sm:block">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">
                  RestoPlan
                </h1>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                  Studio
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-none mt-0.5">
                {db.settings.restaurantName} · {db.settings.operationMode}
              </p>
            </div>
          </div>

          <nav className="flex items-center bg-[#111827] border border-slate-800 rounded-xl p-1">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all ${
                    isActive
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden md:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center bg-[#111827] border border-slate-800 rounded-xl p-0.5 text-xs">
              <button
                onClick={() => setPeriodMode("WEEK")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  periodMode === "WEEK"
                    ? "bg-slate-700 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Semaine
              </button>
              <button
                onClick={() => setPeriodMode("MONTH")}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  periodMode === "MONTH"
                    ? "bg-slate-700 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Mois
              </button>
            </div>

            <button
              onClick={() => setShowAlertsDrawer(true)}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                analytics.alerts.length > 0
                  ? "bg-amber-500/10 border-amber-500/40 text-amber-300 hover:bg-amber-500/20"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span className="hidden lg:inline">Alertes</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  analytics.alerts.length > 0
                    ? "bg-amber-500 text-slate-950"
                    : "bg-emerald-500/30 text-emerald-200"
                }`}
              >
                {analytics.alerts.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 space-y-4">
        {(activeTab === "planning" || activeTab === "stats") && (
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-[#111827] border border-slate-800 rounded-2xl p-3 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handleNavigate(-1)}
                className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-700 text-slate-300"
                title={
                  periodMode === "WEEK"
                    ? "Semaine précédente"
                    : "Mois précédent"
                }
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-4 py-1.5 rounded-xl bg-[#0B0F19] border border-slate-800 text-center min-w-[205px]">
                <div className="text-xs font-bold text-white capitalize">
                  {periodLabel}
                </div>
                <div className="text-[10px] text-slate-400">
                  {periodMode === "WEEK"
                    ? `Semaine indexée (${formatDateISO(activeMonday)})`
                    : "Vue synthèse mensuelle"}
                </div>
              </div>
              <button
                onClick={() => handleNavigate(1)}
                className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-700 text-slate-300"
                title={
                  periodMode === "WEEK" ? "Semaine suivante" : "Mois suivant"
                }
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentDate(new Date())}
                className="px-3 py-2 rounded-xl text-xs font-medium bg-[#0B0F19] border border-slate-800 hover:border-slate-700 text-slate-300"
              >
                Aujourd'hui
              </button>

              <div className="flex sm:hidden items-center bg-[#0B0F19] border border-slate-800 rounded-xl p-0.5 text-xs">
                <button
                  onClick={() => setPeriodMode("WEEK")}
                  className={`px-2.5 py-1 rounded-lg font-medium ${
                    periodMode === "WEEK"
                      ? "bg-slate-700 text-white"
                      : "text-slate-400"
                  }`}
                >
                  Sem.
                </button>
                <button
                  onClick={() => setPeriodMode("MONTH")}
                  className={`px-2.5 py-1 rounded-lg font-medium ${
                    periodMode === "MONTH"
                      ? "bg-slate-700 text-white"
                      : "text-slate-400"
                  }`}
                >
                  Mois
                </button>
              </div>
            </div>

            {activeTab === "planning" && periodMode === "WEEK" && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-[#0B0F19] border border-slate-800 rounded-xl p-1 text-xs">
                  <button
                    onClick={() => setPlanningMode("EMPLOYEE")}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      planningMode === "EMPLOYEE"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    Par Équipier
                  </button>
                  <button
                    onClick={() => setPlanningMode("ROLE")}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      planningMode === "ROLE"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Par Poste
                  </button>
                </div>

                <button
                  onClick={handleCopyPreviousWeek}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0B0F19] border border-slate-700 text-slate-200 hover:bg-slate-800"
                  title="Copier tous les créneaux de la semaine précédente vers cette semaine"
                >
                  <Copy className="w-3.5 h-3.5 text-sky-400" />
                  <span className="hidden sm:inline">Copier sem. préc.</span>
                </button>

                <button
                  onClick={handleFillGapsWithExtras}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Combler Extras
                </button>

                <button
                  onClick={handleAutoPlanWeek}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Auto-planifier
                </button>

                <button
                  onClick={() => setShowImportExportModal(true)}
                  className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-indigo-500/50 text-slate-300 text-xs font-medium"
                  title="Import / Export JSON & Snapshots IndexedDB"
                >
                  <DatabaseBackup className="w-4 h-4 text-indigo-400" />
                  <span className="hidden xl:inline">Sauvegardes</span>
                </button>
                <button
                  onClick={handleExportJSON}
                  className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-600 text-slate-300"
                  title="Exporter JSON"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  onClick={() => window.print()}
                  className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-slate-600 text-slate-300"
                  title="Imprimer"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  onClick={handleResetDemo}
                  className="p-2 rounded-xl bg-[#0B0F19] border border-slate-800 hover:border-rose-500/50 text-slate-400 hover:text-rose-300"
                  title="Nouveau restaurant / Onboarding"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            )}

            {activeTab === "stats" && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <CalendarDays className="w-4 h-4 text-indigo-400" />
                <span>
                  Statistiques synchronisées sur :{" "}
                  <strong className="text-white">
                    {periodMode === "WEEK" ? "la semaine" : "le mois"}
                  </strong>
                </span>
              </div>
            )}
          </div>
        )}

        {activeTab === "planning" &&
          periodMode === "WEEK" &&
          planningMode === "EMPLOYEE" && (
            <PlanningByEmployeeView
              db={db}
              weekDates={weekDates}
              weekShifts={weekShifts}
              rolesMap={rolesMap}
              salleRoles={salleRoles}
              cuisineRoles={cuisineRoles}
              salleEmployees={salleEmployees}
              cuisineEmployees={cuisineEmployees}
              activeServices={activeServices}
              getHalfDayConfig={getHalfDayConfig}
              analytics={analytics}
              onCellClick={(employeeId, dateIso, service, existingShift) =>
                setShiftModal({ employeeId, dateIso, service, existingShift })
              }
              onShiftDrop={handleShiftDrop}
              onShiftDropRejected={(reason) => showToast(reason, "error")}
              onOpenEmployeeDetail={(empId) =>
                setEmployeeDrawer({
                  mode: "view",
                  employeeId: empId,
                  initialTab: "overview",
                })
              }
              onOpenAlerts={() => setShowAlertsDrawer(true)}
            />
          )}

        {activeTab === "planning" &&
          periodMode === "WEEK" &&
          planningMode === "ROLE" && (
            <PlanningByRoleView
              db={db}
              weekDates={weekDates}
              weekShifts={weekShifts}
              salleRoles={salleRoles}
              cuisineRoles={cuisineRoles}
              activeServices={activeServices}
              getHalfDayConfig={getHalfDayConfig}
              onQuickAssign={(roleId, dateIso, service) =>
                setQuickAssignModal({ roleId, dateIso, service })
              }
              onEditShift={(employeeId, dateIso, service, existingShift) =>
                setShiftModal({ employeeId, dateIso, service, existingShift })
              }
            />
          )}

        {activeTab === "planning" && periodMode === "MONTH" && (
          <MonthOverviewView
            monthWeeks={monthWeeks}
            db={db}
            activeServices={activeServices}
            getHalfDayConfig={getHalfDayConfig}
            onSelectDate={(dateObj) => {
              setCurrentDate(dateObj);
              setPeriodMode("WEEK");
            }}
          />
        )}

        {activeTab === "team" && (
          <TeamView
            employees={db.employees}
            rolesMap={rolesMap}
            employeeHours={analytics.employeeHours}
            onCreateEmployee={() =>
              setEmployeeDrawer({
                mode: "create",
                initialDraft: {
                  firstName: "",
                  lastName: "",
                  status: "CONTRACT",
                  weeklyContractHours: 35,
                  maxHoursPerDay: 10,
                  maxHoursPerWeek: 48,
                  skills: db.roles[0]
                    ? [{ roleId: db.roles[0].id, priority: 1 }]
                    : [],
                },
              })
            }
            onEditEmployee={(emp) =>
              setEmployeeDrawer({
                mode: "view",
                employeeId: emp.id,
                initialTab: "profile",
              })
            }
            onDeleteEmployee={handleDeleteEmployee}
            onOpenEmployeeDetail={(empId) =>
              setEmployeeDrawer({
                mode: "view",
                employeeId: empId,
                initialTab: "overview",
              })
            }
          />
        )}

        {activeTab === "stats" && (
          <StatsView
            periodMode={periodMode}
            periodLabel={periodLabel}
            db={db}
            salleRoles={salleRoles}
            cuisineRoles={cuisineRoles}
            rolesMap={rolesMap}
            analytics={analytics}
            onOpenEmployeeDetail={(empId) =>
              setEmployeeDrawer({
                mode: "view",
                employeeId: empId,
                initialTab: "overview",
              })
            }
          />
        )}

        {activeTab === "settings" && (
          <SettingsView
            settings={db.settings}
            days={DAYS}
            salleRoles={salleRoles}
            cuisineRoles={cuisineRoles}
            activeServices={activeServices}
            getHalfDayConfig={getHalfDayConfig}
            updateSettings={updateSettings}
            updateHalfDayConfig={updateHalfDayConfig}
            updateHeadcount={updateHeadcount}
          />
        )}
      </main>

      {shiftModal && (
        <ShiftModal
          modal={shiftModal}
          employee={db.employees.find((e) => e.id === shiftModal.employeeId)}
          roles={db.roles}
          rolesMap={rolesMap}
          config={getHalfDayConfig(
            getDayOfWeekIndex(parseISODate(shiftModal.dateIso)),
            shiftModal.service,
          )}
          operationMode={db.settings.operationMode}
          onClose={() => setShiftModal(null)}
          onSave={handleSaveShift}
          onDelete={handleDeleteShift}
        />
      )}

      {quickAssignModal && (
        <QuickAssignModal
          modal={quickAssignModal}
          role={rolesMap[quickAssignModal.roleId]}
          employees={db.employees.filter((e) => e.active)}
          allShifts={db.shifts}
          config={getHalfDayConfig(
            getDayOfWeekIndex(parseISODate(quickAssignModal.dateIso)),
            quickAssignModal.service,
          )}
          operationMode={db.settings.operationMode}
          onClose={() => setQuickAssignModal(null)}
          onAssign={(empId) => {
            const cfg = getHalfDayConfig(
              getDayOfWeekIndex(parseISODate(quickAssignModal.dateIso)),
              quickAssignModal.service,
            );
            const emp = db.employees.find((e) => e.id === empId);
            handleSaveShift({
              employeeId: empId,
              date: quickAssignModal.dateIso,
              service: quickAssignModal.service,
              roleId: quickAssignModal.roleId,
              department:
                rolesMap[quickAssignModal.roleId]?.department ?? "SALLE",
              startTime: cfg.startTime,
              endTime: cfg.endTime,
              status: "WORKED",
              isAutoFilledExtra: emp?.status === "EXTRA",
            });
            setQuickAssignModal(null);
          }}
        />
      )}

      {employeeDrawer && (
        <EmployeeDetailDrawer
          mode={employeeDrawer.mode}
          initialTab={
            employeeDrawer.mode === "view"
              ? employeeDrawer.initialTab
              : "profile"
          }
          employee={
            employeeDrawer.mode === "view"
              ? db.employees.find((e) => e.id === employeeDrawer.employeeId)
              : undefined
          }
          initialDraft={
            employeeDrawer.mode === "create"
              ? employeeDrawer.initialDraft
              : undefined
          }
          roles={db.roles}
          rolesMap={rolesMap}
          periodMode={periodMode}
          periodLabel={periodLabel}
          periodShifts={periodShifts}
          absences={db.absences}
          unavailabilities={db.unavailabilities}
          activeServices={activeServices}
          analytics={analytics}
          operationMode={db.settings.operationMode}
          onSaveEmployee={handleSaveEmployee}
          onAddAbsence={handleAddAbsence}
          onDeleteAbsence={handleDeleteAbsence}
          onAddUnavailability={handleAddUnavailability}
          onDeleteUnavailability={handleDeleteUnavailability}
          onClose={() => setEmployeeDrawer(null)}
          onCopySuccess={() =>
            showToast("Planning individuel copié (prêt pour WhatsApp/SMS).")
          }
        />
      )}

      {showImportExportModal && (
        <ImportExportModal
          snapshots={snapshots}
          onClose={() => setShowImportExportModal(false)}
          onExportJson={handleExportJSON}
          onImportDatabase={async (incoming, mode) => {
            await importDatabase(incoming, mode);
            showToast(
              mode === "replace"
                ? "Base remplacée (snapshot de secours créé)."
                : "Import fusionné par ID (snapshot de secours créé).",
            );
          }}
          onCreateSnapshot={async (reason) => {
            await saveSnapshotNow(reason);
            showToast("Snapshot local enregistré.");
          }}
          onRestoreSnapshot={async (snap) => {
            await restoreSnapshot(snap);
            showToast("Snapshot restauré.");
          }}
          onDeleteSnapshot={async (id) => {
            await removeSnapshot(id);
            showToast("Snapshot supprimé.", "info");
          }}
        />
      )}

      {showAlertsDrawer && (
        <AlertsDrawer
          alerts={analytics.alerts}
          onClose={() => setShowAlertsDrawer(false)}
          enableDailyRestRule={db.settings.enableDailyRestRule}
          minWeeklyRestDays={db.settings.minWeeklyRestDays}
        />
      )}

      {toast && (
        <div
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-md text-sm font-medium no-print"
          style={{
            backgroundColor:
              toast.type === "error"
                ? "rgba(127,29,29,0.92)"
                : toast.type === "info"
                  ? "rgba(30,41,59,0.95)"
                  : "rgba(6,78,59,0.92)",
            borderColor:
              toast.type === "error"
                ? "rgba(239,68,68,0.4)"
                : toast.type === "info"
                  ? "rgba(148,163,184,0.3)"
                  : "rgba(16,185,129,0.4)",
          }}
        >
          {toast.type === "error" ? (
            <AlertTriangle className="w-4 h-4 text-rose-300" />
          ) : toast.type === "info" ? (
            <Info className="w-4 h-4 text-sky-300" />
          ) : (
            <Check className="w-4 h-4 text-emerald-300" />
          )}
          <span className="text-white">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
