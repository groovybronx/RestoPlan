import {
  ArrowLeft,
  ArrowRight,
  Check,
  Sparkles,
  Upload,
  Utensils,
} from "lucide-react";
import { type ChangeEvent, useState } from "react";
import { DEFAULT_EMPLOYEE_LIMITS, DEFAULT_ROLES } from "../data/defaults";
import { getEmployeeIdPrefix } from "../utils/labels";
import { ROLE_COLOR_PALETTE } from "../styles/palette";
import type {
  Database,
  Department,
  Employee,
  ParseImportOutcome,
  Role,
} from "../types";
import { generateId } from "../utils/time";
import {
  buildOnboardingDatabase,
  createInitialOnboardingSettings,
  hasEmployeesWithoutValidRole,
  type OnboardingSettingsDraft,
  reconcileEmployeesAfterRoleRemoval,
} from "./onboarding/onboardingHelpers";
import { RestaurantStep } from "./onboarding/RestaurantStep";
import { RolesStep } from "./onboarding/RolesStep";
import { type OnboardingEmployeeInput, TeamStep } from "./onboarding/TeamStep";

interface OnboardingWizardProps {
  onComplete: (initialDb: Database) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onParseImportJson: (text: string) => ParseImportOutcome;
  onImportJson: (incoming: Database) => Promise<void>;
}

const STEPS = [
  { num: 1, label: "Restaurant" },
  { num: 2, label: "Postes" },
  { num: 3, label: "Équipe (optionnel)" },
] as const;

export function OnboardingWizard({
  onComplete,
  onLoadDemo,
  onParseImportJson,
  onImportJson,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);

  // Step 1: Restaurant settings
  const [settings, setSettings] = useState<OnboardingSettingsDraft>(
    createInitialOnboardingSettings,
  );

  // Step 2: Roles
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(
    () => new Set(DEFAULT_ROLES.map((r) => r.id)),
  );
  const [customRoles, setCustomRoles] = useState<Role[]>([]);

  // Step 3: Optional first employees
  const [employees, setEmployees] = useState<Employee[]>([]);

  const availableRoles: Role[] = [
    ...DEFAULT_ROLES.filter((r) => selectedRoleIds.has(r.id)),
    ...customRoles,
  ];

  const handleSettingsChange = <K extends keyof OnboardingSettingsDraft>(
    key: K,
    value: OnboardingSettingsDraft[K],
  ): void => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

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
      setEmployees((prev) => reconcileEmployeesAfterRoleRemoval(prev, roleId));
    }
  };

  const handleAddCustomRole = (name: string, department: Department): void => {
    const color =
      ROLE_COLOR_PALETTE[
        (customRoles.length + DEFAULT_ROLES.length) % ROLE_COLOR_PALETTE.length
      ];
    const role: Role = {
      id: generateId("role"),
      name,
      department,
      color,
      sortOrder: DEFAULT_ROLES.length + customRoles.length + 1,
    };
    setCustomRoles((prev) => [...prev, role]);
  };

  const handleRemoveCustomRole = (roleId: string): void => {
    setCustomRoles((prev) => prev.filter((r) => r.id !== roleId));
    setEmployees((prev) => reconcileEmployeesAfterRoleRemoval(prev, roleId));
  };

  const handleAddEmployee = (input: OnboardingEmployeeInput): void => {
    const created: Employee = {
      id: generateId(getEmployeeIdPrefix(input.status)),
      firstName: input.firstName,
      lastName: input.lastName,
      status: input.status,
      weeklyContractHours: input.weeklyContractHours,
      maxHoursPerDay: DEFAULT_EMPLOYEE_LIMITS.maxHoursPerDay,
      maxHoursPerWeek: 44,
      skills: [{ roleId: input.roleId, priority: 1 }],
      active: true,
    };
    setEmployees((prev) => [...prev, created]);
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

  const hasEmployeeWithoutRole = hasEmployeesWithoutValidRole(
    employees,
    availableRoles,
  );

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setImportError(null);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const parsed = onParseImportJson(text);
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
      const initialDb = buildOnboardingDatabase(
        settings,
        availableRoles,
        employees,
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
    <div className="min-h-screen bg-subtle text-fg flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rp-modal-panel flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-border bg-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Utensils className="w-5 h-5 text-fg" />
            </div>
            <div>
              <h1 className="text-base font-bold text-fg">
                Bienvenue sur RestoPlan
              </h1>
              <p className="text-xs text-fg-muted">
                Configuration initiale — démarrez sur une base vierge sans
                données de test
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted hover:bg-hover text-[11px] font-semibold text-fg cursor-pointer">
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
        <div className="px-6 py-3 border-b border-border/80 bg-subtle/60 flex items-center gap-2 text-xs">
          {STEPS.map((s, idx) => (
            <div key={s.num} className="flex items-center gap-2">
              {idx > 0 && <span className="w-6 h-px bg-border-strong" />}
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                  step === s.num
                    ? "bg-indigo-600 text-white"
                    : step > s.num
                      ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                      : "bg-muted text-fg-muted"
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
            <RestaurantStep
              settings={settings}
              onChange={handleSettingsChange}
            />
          )}

          {step === 2 && (
            <RolesStep
              selectedRoleIds={selectedRoleIds}
              customRoles={customRoles}
              availableRolesCount={availableRoles.length}
              onToggleDefaultRole={toggleDefaultRole}
              onAddCustomRole={handleAddCustomRole}
              onRemoveCustomRole={handleRemoveCustomRole}
            />
          )}

          {step === 3 && (
            <TeamStep
              employees={employees}
              availableRoles={availableRoles}
              onAddEmployee={handleAddEmployee}
              onRemoveEmployee={handleRemoveEmployee}
              onAssignEmployeeRole={handleAssignEmployeeRole}
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border bg-subtle flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-fg-secondary hover:bg-hover disabled:opacity-30"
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
