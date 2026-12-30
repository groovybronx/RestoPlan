import { ArrowRight, CalendarRange, Clock } from "lucide-react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import type {
  DayInfo,
  HalfDayConfig,
  OperationMode,
  Role,
  ServiceType,
  Settings,
} from "../types";
import { HcrRulesCard } from "./settings/HcrRulesCard";
import { ManagerRolesSection } from "./settings/ManagerRolesSection";
import { OpeningHoursSection } from "./settings/OpeningHoursSection";

interface SettingsViewProps {
  settings: Settings;
  days: DayInfo[];
  salleRoles: Role[];
  cuisineRoles: Role[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  updateSettings: (patch: Partial<Settings>) => void;
  updateHalfDayConfig: (
    dayOfWeek: number,
    service: ServiceType,
    patch: Partial<HalfDayConfig>,
  ) => void;
  updateRole: (roleId: string, patch: Partial<Role>) => void;
  onOpenTemplatesTab: () => void;
}

const OPERATION_MODES: Array<{
  id: OperationMode;
  label: string;
  desc: string;
}> = [
  { id: "COUPURE", label: "Coupure", desc: "Midi + Soir" },
  { id: "CONTINU", label: "Continu", desc: "Service unique" },
  { id: "MIXTE", label: "Mixte", desc: "Selon les jours" },
];

export function SettingsView({
  settings,
  days,
  salleRoles,
  cuisineRoles,
  activeServices,
  getHalfDayConfig,
  updateSettings,
  updateHalfDayConfig,
  updateRole,
  onOpenTemplatesTab,
}: SettingsViewProps) {
  const allRoles = [...salleRoles, ...cuisineRoles];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-fg">
          Paramètres & Règles métier
        </h2>
        <p className="text-xs text-fg-muted">
          Toutes les modifications sont enregistrées immédiatement et
          recalculent le planning et les alertes en temps réel.
        </p>
      </div>

      {/* Block 1: Operation mode & HCR rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rp-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-bold text-fg">
              Établissement & Mode d'exploitation
            </h3>
          </div>

          <div>
            <label className="block text-xs text-fg-muted mb-1.5">
              Nom du restaurant
            </label>
            <input
              type="text"
              value={settings.restaurantName}
              onChange={(e) =>
                updateSettings({ restaurantName: e.target.value })
              }
              className="w-full rp-input"
            />
          </div>

          <div>
            <label className="block text-xs text-fg-muted mb-2">
              Type de service
            </label>
            <div className="grid grid-cols-3 gap-2">
              {OPERATION_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateSettings({ operationMode: m.id })}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    settings.operationMode === m.id
                      ? "bg-indigo-600/20 border-indigo-500 text-fg"
                      : "bg-subtle border-border text-fg-muted hover:border-border-strong"
                  }`}
                >
                  <div className="text-xs font-bold">{m.label}</div>
                  <div className="text-[10px] opacity-75">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <HcrRulesCard settings={settings} updateSettings={updateSettings} />
      </div>

      <OpeningHoursSection
        operationMode={settings.operationMode}
        days={days}
        activeServices={activeServices}
        getHalfDayConfig={getHalfDayConfig}
        updateHalfDayConfig={updateHalfDayConfig}
      />

      <div className="rp-card p-5 flex flex-wrap items-center justify-between gap-4 border-accent/30 bg-accent/5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
            <CalendarRange className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-fg">
              Effectifs cibles & Semaines types
            </h3>
            <p className="text-xs text-fg-muted mt-0.5 max-w-xl">
              Les effectifs cibles par service et par poste sont désormais
              définis dans vos <strong>Modèles de semaines</strong>{" "}
              (glisser-déposer avec horaires précis par créneau) et attribuables
              sur toute l&apos;année dans le calendrier des saisons.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenTemplatesTab}
          className="h-9 px-4 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
        >
          Ouvrir Modèles & Saisons
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <ManagerRolesSection roles={allRoles} updateRole={updateRole} />
    </div>
  );
}
