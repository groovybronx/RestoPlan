import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Utensils,
  Wine,
} from "lucide-react";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { DEFAULT_ROLES, DEFAULT_SETTINGS } from "../data/defaults";
import { createEmptyDatabase } from "../storage/database";
import { parseImportJsonText } from "../storage/importExport";
import type {
  Database,
  Department,
  Employee,
  EmployeeStatus,
  OperationMode,
  Role,
} from "../types";
import { generateId } from "../utils/time";

interface OnboardingWizardProps {
  onComplete: (initialDb: Database) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onImportJson: (incoming: Database) => Promise<void>;
}

const ROLE_COLORS = [
  "#6366F1",
  "#0EA5E9",
  "#10B981",
  "#F59E0B",
  "#F97316",
  "#EC4899",
  "#8B5CF6",
  "#14B8A6",
];

export function OnboardingWizard({
  onComplete,
  onLoadDemo,
  onImportJson,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Step 1: Restaurant settings
  const [restaurantName, setRestaurantName] = useState<string>("");
  const [operationMode, setOperationMode] = useState<OperationMode>("COUPURE");
  const [defaultMidiStart, setDefaultMidiStart] = useState<string>(
    DEFAULT_SETTINGS.defaultMidiStart,
  );
  const [defaultMidiEnd, setDefaultMidiEnd] = useState<string>(
    DEFAULT_SETTINGS.defaultMidiEnd,
  );
  const [defaultSoirStart, setDefaultSoirStart] = useState<string>(
    DEFAULT_SETTINGS.defaultSoirStart,
  );
  const [defaultSoirEnd, setDefaultSoirEnd] = useState<string>(
    DEFAULT_SETTINGS.defaultSoirEnd,
  );
  const [enableDailyRestRule, setEnableDailyRestRule] = useState<boolean>(true);
  const [minDailyRestHours, setMinDailyRestHours] = useState<number>(
    DEFAULT_SETTINGS.minDailyRestHours,
  );
  const [enableDailyAmplitudeRule, setEnableDailyAmplitudeRule] =
    useState<boolean>(DEFAULT_SETTINGS.enableDailyAmplitudeRule);
  const [maxDailyAmplitudeHours, setMaxDailyAmplitudeHours] = useState<number>(
    DEFAULT_SETTINGS.maxDailyAmplitudeHours,
  );
  const [enableMealBreak, setEnableMealBreak] = useState<boolean>(
    DEFAULT_SETTINGS.enableMealBreak,
  );
  const [defaultBreakMinutes, setDefaultBreakMinutes] = useState<number>(
    DEFAULT_SETTINGS.defaultBreakMinutes,
  );
  const [minWeeklyRestDays, setMinWeeklyRestDays] = useState<number>(
    DEFAULT_SETTINGS.minWeeklyRestDays,
  );
  const [requireConsecutiveRestDays, setRequireConsecutiveRestDays] =
    useState<boolean>(false);

  // Step 2: Roles
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(
    () => new Set(DEFAULT_ROLES.map((r) => r.id)),
  );
  const [customRoles, setCustomRoles] = useState<Role[]>([]);
  const [newRoleName, setNewRoleName] = useState<string>("");
  const [newRoleDept, setNewRoleDept] = useState<Department>("SALLE");

  // Step 3: Optional first employees
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empFirstName, setEmpFirstName] = useState<string>("");
  const [empLastName, setEmpLastName] = useState<string>("");
  const [empStatus, setEmpStatus] = useState<EmployeeStatus>("CONTRACT");
  const [empHours, setEmpHours] = useState<number>(35);
  const [empRoleId, setEmpRoleId] = useState<string>("");

  const availableRoles: Role[] = [
    ...DEFAULT_ROLES.filter((r) => selectedRoleIds.has(r.id)),
    ...customRoles,
  ];
  const effectiveEmpRoleId = availableRoles.some((r) => r.id === empRoleId)
    ? empRoleId
    : (availableRoles[0]?.id ?? "");

  const toggleDefaultRole = (roleId: string): void => {
    const isRemoving = selectedRoleIds.has(roleId);
    setSelectedRoleIds((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) {
        next.delete(roleId);
      } else {
        next.add(roleId);
      }
      return next;
    });
    if (isRemoving) {
      if (empRoleId === roleId) setEmpRoleId("");
      setEmployees((prev) =>
        prev.map((emp) => ({
          ...emp,
          skills: emp.skills.filter((sk) => sk.roleId !== roleId),
        })),
      );
    }
  };

  const handleAddCustomRole = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const trimmed = newRoleName.trim();
    if (!trimmed) return;
    const color =
      ROLE_COLORS[
        (customRoles.length + DEFAULT_ROLES.length) % ROLE_COLORS.length
      ];
    const role: Role = {
      id: generateId("role"),
      name: trimmed,
      department: newRoleDept,
      color,
      sortOrder: DEFAULT_ROLES.length + customRoles.length + 1,
    };
    setCustomRoles((prev) => [...prev, role]);
    setNewRoleName("");
  };

  const handleRemoveCustomRole = (roleId: string): void => {
    setCustomRoles((prev) => prev.filter((r) => r.id !== roleId));
    if (empRoleId === roleId) setEmpRoleId("");
    setEmployees((prev) =>
      prev.map((emp) => ({
        ...emp,
        skills: emp.skills.filter((sk) => sk.roleId !== roleId),
      })),
    );
  };

  const handleAddEmployee = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const first = empFirstName.trim();
    const last = empLastName.trim();
    const chosenRoleId = effectiveEmpRoleId;
    if (!first || !last || !chosenRoleId) return;

    const created: Employee = {
      id: generateId(empStatus === "EXTRA" ? "ext" : "emp"),
      firstName: first,
      lastName: last,
      status: empStatus,
      weeklyContractHours:
        empStatus === "CONTRACT" ? Number(empHours) || 35 : null,
      maxHoursPerDay: 10,
      maxHoursPerWeek: 44,
      skills: [{ roleId: chosenRoleId, priority: 1 }],
      active: true,
    };
    setEmployees((prev) => [...prev, created]);
    setEmpFirstName("");
    setEmpLastName("");
  };

  const handleRemoveEmployee = (empId: string): void => {
    setEmployees((prev) => prev.filter((e) => e.id !== empId));
  };

  const handleAssignEmployeeRole = (empId: string, roleId: string): void => {
    if (!roleId) return;
    setEmployees((prev) =>
      prev.map((emp) =>
        emp.id === empId ? { ...emp, skills: [{ roleId, priority: 1 }] } : emp,
      ),
    );
  };

  const hasEmployeeWithoutRole = employees.some(
    (emp) =>
      emp.skills.length === 0 ||
      !emp.skills.some((sk) => availableRoles.some((r) => r.id === sk.roleId)),
  );

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setImportError(null);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const parsed = parseImportJsonText(text);
      if (!parsed.ok) {
        setImportError(parsed.error);
        return;
      }
      setIsBusy(true);
      void onImportJson(parsed.database)
        .catch((error: unknown) => {
          setImportError(
            error instanceof Error
              ? error.message
              : "Échec de l'importation en base IndexedDB.",
          );
        })
        .finally(() => setIsBusy(false));
    };
    reader.onerror = () => {
      setImportError("Impossible de lire le fichier JSON.");
    };
    reader.readAsText(file);
  };

  const handleFinish = async (): Promise<void> => {
    if (availableRoles.length === 0) return;
    if (hasEmployeeWithoutRole) {
      setImportError(
        "Attribuez un poste valide à chaque équipier avant de démarrer.",
      );
      return;
    }
    setImportError(null);
    setIsBusy(true);
    try {
      const trimmedName = restaurantName.trim() || "Mon Restaurant";
      const updatedSchedule = DEFAULT_SETTINGS.scheduleConfig.map((cfg) => ({
        ...cfg,
        startTime: cfg.service === "MIDI" ? defaultMidiStart : defaultSoirStart,
        endTime: cfg.service === "MIDI" ? defaultMidiEnd : defaultSoirEnd,
        requiredHeadcount: Object.fromEntries(
          availableRoles.map((r) => [r.id, 0]),
        ),
      }));

      const availableRoleIds = new Set(availableRoles.map((r) => r.id));
      const reconciledEmployees = employees.map((emp) => ({
        ...emp,
        skills: emp.skills.filter((sk) => availableRoleIds.has(sk.roleId)),
      }));

      const initialDb = createEmptyDatabase(
        {
          restaurantName: trimmedName,
          operationMode,
          defaultMidiStart,
          defaultMidiEnd,
          defaultSoirStart,
          defaultSoirEnd,
          enableDailyRestRule,
          minDailyRestHours: Math.max(0, minDailyRestHours),
          enableDailyAmplitudeRule,
          maxDailyAmplitudeHours: Math.max(1, maxDailyAmplitudeHours),
          enableMealBreak,
          defaultBreakMinutes: Math.max(0, Math.round(defaultBreakMinutes)),
          minWeeklyRestDays: Math.max(0, Math.min(3, minWeeklyRestDays)),
          requireConsecutiveRestDays,
          scheduleConfig: updatedSchedule,
        },
        availableRoles.map((r, idx) => ({ ...r, sortOrder: idx + 1 })),
        reconciledEmployees,
      );
      await onComplete(initialDb);
    } catch (error: unknown) {
      setImportError(
        error instanceof Error
          ? error.message
          : "Échec de l'enregistrement de la configuration en base IndexedDB.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F172A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Utensils className="w-5 h-5 text-slate-900 dark:text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-white">
                Bienvenue sur RestoPlan
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Configuration initiale — démarrez sur une base vierge sans
                données de test
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Importer JSON
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setImportError(null);
                setIsBusy(true);
                void onLoadDemo()
                  .catch((error: unknown) => {
                    setImportError(
                      error instanceof Error
                        ? error.message
                        : "Impossible de charger les données de démonstration.",
                    );
                  })
                  .finally(() => setIsBusy(false));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-[11px] font-semibold text-amber-800 dark:text-amber-300 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Charger démo
            </button>
          </div>
        </div>

        {/* Stepper */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0B0F19]/60 flex items-center gap-2 text-xs">
          {[
            { num: 1, label: "Restaurant" },
            { num: 2, label: "Postes" },
            { num: 3, label: "Équipe (optionnel)" },
          ].map((s, idx) => (
            <div key={s.num} className="flex items-center gap-2">
              {idx > 0 && (
                <span className="w-6 h-px bg-slate-300 dark:bg-slate-700" />
              )}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                  step === s.num
                    ? "bg-indigo-600 text-white"
                    : step > s.num
                      ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                }`}
              >
                {step > s.num ? <Check className="w-3 h-3" /> : s.num}
                <span>{s.label}</span>
              </span>
            </div>
          ))}
        </div>

        {importError && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-800 dark:text-rose-200">
            {importError}
          </div>
        )}

        {/* Body */}
        <div className="p-6 space-y-5 flex-1">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Nom du restaurant
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Ex: Le Bistrot du Port"
                  value={restaurantName}
                  onChange={(e) => setRestaurantName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Mode de service
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "COUPURE", label: "Coupure", desc: "Midi + Soir" },
                      {
                        id: "CONTINU",
                        label: "Continu",
                        desc: "Service unique",
                      },
                      { id: "MIXTE", label: "Mixte", desc: "Selon les jours" },
                    ] as const
                  ).map((mode) => (
                    <button
                      type="button"
                      key={mode.id}
                      onClick={() => setOperationMode(mode.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        operationMode === mode.id
                          ? "bg-indigo-500/15 border-indigo-500 text-slate-900 dark:text-white"
                          : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="text-xs font-bold">{mode.label}</div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                        {mode.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {operationMode === "CONTINU"
                      ? "Horaires service continu"
                      : "Horaires Midi par défaut"}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={defaultMidiStart}
                      onChange={(e) => setDefaultMidiStart(e.target.value)}
                      className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="time"
                      value={defaultMidiEnd}
                      onChange={(e) => setDefaultMidiEnd(e.target.value)}
                      className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {operationMode !== "CONTINU" && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Horaires Soir par défaut
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={defaultSoirStart}
                        onChange={(e) => setDefaultSoirStart(e.target.value)}
                        className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="time"
                        value={defaultSoirEnd}
                        onChange={(e) => setDefaultSoirEnd(e.target.value)}
                        className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableDailyRestRule}
                    onChange={(e) => setEnableDailyRestRule(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  Alerter si repos quotidien &lt; {minDailyRestHours}h
                </label>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>Repos :</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step={0.5}
                    value={minDailyRestHours}
                    onChange={(e) =>
                      setMinDailyRestHours(Number(e.target.value))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white text-center"
                  />
                  <span className="text-slate-600 dark:text-slate-400">h</span>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableDailyAmplitudeRule}
                    onChange={(e) =>
                      setEnableDailyAmplitudeRule(e.target.checked)
                    }
                    className="rounded border-slate-600"
                  />
                  Amplitude max
                </label>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step={0.5}
                    value={maxDailyAmplitudeHours}
                    onChange={(e) =>
                      setMaxDailyAmplitudeHours(Number(e.target.value))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white text-center"
                  />
                  <span className="text-slate-600 dark:text-slate-400">h</span>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableMealBreak}
                    onChange={(e) => setEnableMealBreak(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  Pause repas
                </label>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="number"
                    min={0}
                    max={180}
                    step={5}
                    value={defaultBreakMinutes}
                    onChange={(e) =>
                      setDefaultBreakMinutes(Number(e.target.value))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white text-center"
                  />
                  <span className="text-slate-600 dark:text-slate-400">
                    min
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span>Repos :</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    step={0.5}
                    value={minDailyRestHours}
                    onChange={(e) =>
                      setMinDailyRestHours(Number(e.target.value))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white text-center"
                  />
                  <span className="text-slate-600 dark:text-slate-400">h</span>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableDailyAmplitudeRule}
                    onChange={(e) =>
                      setEnableDailyAmplitudeRule(e.target.checked)
                    }
                    className="rounded border-slate-600"
                  />
                  Amplitude max
                </label>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step={0.5}
                    value={maxDailyAmplitudeHours}
                    onChange={(e) =>
                      setMaxDailyAmplitudeHours(Number(e.target.value))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white text-center"
                  />
                  <span className="text-slate-600 dark:text-slate-400">h</span>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableMealBreak}
                    onChange={(e) => setEnableMealBreak(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  Pause repas
                </label>
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="number"
                    min={0}
                    max={180}
                    step={5}
                    value={defaultBreakMinutes}
                    onChange={(e) =>
                      setDefaultBreakMinutes(Number(e.target.value))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white text-center"
                  />
                  <span className="text-slate-600 dark:text-slate-400">min</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span>Repos hebdo min. :</span>
                  <input
                    type="number"
                    min={0}
                    max={3}
                    value={minWeeklyRestDays}
                    onChange={(e) =>
                      setMinWeeklyRestDays(Number(e.target.value))
                    }
                    className="w-14 px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white text-center"
                  />
                  <span className="text-slate-600 dark:text-slate-400">j</span>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer w-full">
                  <input
                    type="checkbox"
                    checked={requireConsecutiveRestDays}
                    onChange={(e) =>
                      setRequireConsecutiveRestDays(e.target.checked)
                    }
                    className="rounded border-slate-600"
                  />
                  Exiger que les jours de repos soient consécutifs
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Sélectionnez les postes de votre établissement ou ajoutez-en de
                nouveaux. Vous pourrez modifier ces postes plus tard.
              </p>

              {(["SALLE", "CUISINE"] as const).map((dept) => {
                const Icon = dept === "SALLE" ? Wine : Utensils;
                const deptDefaults = DEFAULT_ROLES.filter(
                  (r) => r.department === dept,
                );
                const deptCustom = customRoles.filter(
                  (r) => r.department === dept,
                );
                return (
                  <div
                    key={dept}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Icon className="w-3.5 h-3.5 text-indigo-400" />
                      {dept === "SALLE" ? "Salle & Bar" : "Cuisine & Plonge"}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {deptDefaults.map((role) => {
                        const active = selectedRoleIds.has(role.id);
                        return (
                          <button
                            type="button"
                            key={role.id}
                            onClick={() => toggleDefaultRole(role.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                              active
                                ? "text-slate-900 dark:text-white"
                                : "bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 text-slate-500"
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: `${role.color}28`,
                                    borderColor: role.color,
                                    color: role.color,
                                  }
                                : undefined
                            }
                          >
                            {active ? "✓ " : ""}
                            {role.name}
                          </button>
                        );
                      })}
                      {deptCustom.map((role) => (
                        <span
                          key={role.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border"
                          style={{
                            backgroundColor: `${role.color}28`,
                            borderColor: role.color,
                            color: role.color,
                          }}
                        >
                          {role.name}
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomRole(role.id)}
                            aria-label={`Retirer le poste ${role.name}`}
                            className="hover:opacity-70"
                            title="Retirer ce poste"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}

              <form onSubmit={handleAddCustomRole} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Nouveau poste (ex: Pizzaiolo, Sommelier...)"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-500"
                />
                <select
                  value={newRoleDept}
                  onChange={(e) => setNewRoleDept(e.target.value as Department)}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                >
                  <option value="SALLE">Salle</option>
                  <option value="CUISINE">Cuisine</option>
                </select>
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter
                </button>
              </form>

              {availableRoles.length === 0 && (
                <p className="text-xs text-rose-400">
                  Activez au moins un poste pour continuer.
                </p>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Ajoutez vos premiers équipiers maintenant, ou laissez vide pour
                démarrer avec une base totalement vierge.
              </p>

              <form
                onSubmit={handleAddEmployee}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Prénom"
                    value={empFirstName}
                    onChange={(e) => setEmpFirstName(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-500"
                  />
                  <input
                    type="text"
                    placeholder="Nom"
                    value={empLastName}
                    onChange={(e) => setEmpLastName(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={empStatus}
                    onChange={(e) =>
                      setEmpStatus(e.target.value as EmployeeStatus)
                    }
                    className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="CONTRACT">Contrat</option>
                    <option value="EXTRA">Extra</option>
                  </select>
                  {empStatus === "CONTRACT" ? (
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={empHours}
                      onChange={(e) => setEmpHours(Number(e.target.value))}
                      className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                      placeholder="h/sem."
                    />
                  ) : (
                    <div className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#111827]/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex items-center">
                      Sans contrat
                    </div>
                  )}
                  <select
                    value={effectiveEmpRoleId}
                    onChange={(e) => setEmpRoleId(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#111827] border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    {availableRoles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter à l'équipe
                </button>
              </form>

              {employees.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500">
                  Aucun équipier ajouté — vous commencerez sur un planning
                  vierge.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {employees.map((emp) => {
                    const role = availableRoles.find(
                      (r) => r.id === emp.skills[0]?.roleId,
                    );
                    return (
                      <div
                        key={emp.id}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {emp.firstName} {emp.lastName}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {emp.status === "EXTRA"
                              ? "EXTRA"
                              : `${emp.weeklyContractHours}h`}
                          </span>
                          {role ? (
                            <span
                              className="text-[10px] font-medium"
                              style={{ color: role.color }}
                            >
                              {role.name}
                            </span>
                          ) : (
                            <select
                              aria-label={`Choisir un poste pour ${emp.firstName} ${emp.lastName}`}
                              value=""
                              onChange={(e) =>
                                handleAssignEmployeeRole(emp.id, e.target.value)
                              }
                              className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-[10px] font-semibold text-amber-800 dark:text-amber-300"
                            >
                              <option value="" disabled>
                                Poste retiré — choisir...
                              </option>
                              {availableRoles.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveEmployee(emp.id)}
                          aria-label={`Supprimer ${emp.firstName} ${emp.lastName}`}
                          className="p-1 text-slate-500 hover:text-rose-400"
                          title="Supprimer cet équipier"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F172A] flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Retour
          </button>

          {step < 3 ? (
            <button
              type="button"
              disabled={step === 2 && availableRoles.length === 0}
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-40"
            >
              Suivant
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={
                isBusy || availableRoles.length === 0 || hasEmployeeWithoutRole
              }
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              Démarrer RestoPlan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
