import { Clock, ShieldAlert } from "lucide-react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import type {
  DayInfo,
  HalfDayConfig,
  OperationMode,
  Role,
  ServiceType,
  Settings,
} from "../types";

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
  updateHeadcount: (
    dayOfWeek: number,
    service: ServiceType,
    roleId: string,
    value: string,
  ) => void;
  updateRole: (roleId: string, patch: Partial<Role>) => void;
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
  updateHeadcount,
  updateRole,
}: SettingsViewProps) {
  const allRoles = [...salleRoles, ...cuisineRoles];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Paramètres & Règles métier
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Toutes les modifications sont enregistrées immédiatement et
          recalculent le planning et les alertes en temps réel.
        </p>
      </div>

      {/* Block 1: Operation mode & HCR rules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Établissement & Mode d'exploitation
            </h3>
          </div>

          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
              Nom du restaurant
            </label>
            <input
              type="text"
              value={settings.restaurantName}
              onChange={(e) =>
                updateSettings({ restaurantName: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-600 dark:text-slate-400 mb-2">
              Type de service
            </label>
            <div className="grid grid-cols-3 gap-2">
              {OPERATION_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => updateSettings({ operationMode: m.id })}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    settings.operationMode === m.id
                      ? "bg-indigo-600/20 border-indigo-500 text-slate-900 dark:text-white"
                      : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="text-xs font-bold">{m.label}</div>
                  <div className="text-[10px] opacity-75">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* HCR vigilance rules */}
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Règles de vigilance (Alertes visuelles uniquement)
            </h3>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Repos quotidien minimum ({settings.minDailyRestHours}h)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Alerte si moins de {settings.minDailyRestHours}h entre la fin
                  du soir et le midi suivant (pauses incluses).
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    enableDailyRestRule: !settings.enableDailyRestRule,
                  })
                }
                className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  settings.enableDailyRestRule
                    ? "bg-indigo-600"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
                role="switch"
                aria-checked={settings.enableDailyRestRule}
                aria-label={`Activer la règle de repos quotidien de ${settings.minDailyRestHours}h`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.enableDailyRestRule
                      ? "translate-x-6"
                      : "translate-x-0"
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-xs">
              <label
                htmlFor="min-daily-rest-hours"
                className="text-slate-600 dark:text-slate-400"
              >
                Durée minimale (h)
              </label>
              <input
                id="min-daily-rest-hours"
                type="number"
                min="0"
                max="24"
                step="0.5"
                value={settings.minDailyRestHours}
                onChange={(e) =>
                  updateSettings({
                    minDailyRestHours: Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-20 px-2.5 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white text-right"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Amplitude journalière maximale (
                  {settings.maxDailyAmplitudeHours}h)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Écart max entre la 1re entrée et la dernière sortie du jour
                  (pauses et coupures incluses).
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    enableDailyAmplitudeRule:
                      !settings.enableDailyAmplitudeRule,
                  })
                }
                className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  settings.enableDailyAmplitudeRule
                    ? "bg-indigo-600"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
                role="switch"
                aria-checked={settings.enableDailyAmplitudeRule}
                aria-label={`Activer la règle d'amplitude journalière maximale de ${settings.maxDailyAmplitudeHours}h`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.enableDailyAmplitudeRule
                      ? "translate-x-6"
                      : "translate-x-0"
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-xs">
              <label
                htmlFor="max-daily-amplitude-hours"
                className="text-slate-600 dark:text-slate-400"
              >
                Amplitude maximale (h)
              </label>
              <input
                id="max-daily-amplitude-hours"
                type="number"
                min="1"
                max="24"
                step="0.5"
                value={settings.maxDailyAmplitudeHours}
                onChange={(e) =>
                  updateSettings({
                    maxDailyAmplitudeHours: Math.max(1, Number(e.target.value)),
                  })
                }
                className="w-20 px-2.5 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white text-right"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Pause repas déduite par shift ({settings.defaultBreakMinutes}{" "}
                  min)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Appliquée 1 fois par shift travaillé (modifiable au cas par
                  cas dans la modale de shift).
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    enableMealBreak: !settings.enableMealBreak,
                  })
                }
                className={`w-12 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                  settings.enableMealBreak
                    ? "bg-indigo-600"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
                role="switch"
                aria-checked={settings.enableMealBreak}
                aria-label="Activer la déduction automatique de la pause repas"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.enableMealBreak ? "translate-x-6" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800/80 text-xs">
              <label
                htmlFor="default-break-minutes"
                className="text-slate-600 dark:text-slate-400"
              >
                Durée par défaut (min)
              </label>
              <input
                id="default-break-minutes"
                type="number"
                min="0"
                max="180"
                step="5"
                value={settings.defaultBreakMinutes}
                onChange={(e) =>
                  updateSettings({
                    defaultBreakMinutes: Math.max(
                      0,
                      Math.round(Number(e.target.value)),
                    ),
                  })
                }
                className="w-20 px-2.5 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white text-right"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Repos hebdomadaire minimum
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Paramétrable par palier de 0,5 journée
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-800 dark:text-indigo-300 border border-indigo-500/30 text-xs font-bold">
                {settings.minWeeklyRestDays} j
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="3"
              step="0.5"
              value={settings.minWeeklyRestDays}
              onChange={(e) =>
                updateSettings({ minWeeklyRestDays: Number(e.target.value) })
              }
              className="w-full accent-indigo-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>0j</span>
              <span>0.5j</span>
              <span>1j</span>
              <span>1.5j</span>
              <span>2j</span>
              <span>2.5j</span>
              <span>3j</span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800/80">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Imposer des jours de repos consécutifs
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Bloque la planification auto si le bloc de repos continu est
                  inférieur à {settings.minWeeklyRestDays} j
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    requireConsecutiveRestDays:
                      !settings.requireConsecutiveRestDays,
                  })
                }
                className={`w-12 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                  settings.requireConsecutiveRestDays
                    ? "bg-indigo-600"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
                role="switch"
                aria-checked={settings.requireConsecutiveRestDays}
                aria-label="Imposer des jours de repos consécutifs"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    settings.requireConsecutiveRestDays
                      ? "translate-x-6"
                      : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Block 2: Half-day opening hours */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Ouverture / Fermeture & Horaires par demi-journée
          </h3>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Défaut : Midi 10:30 – 15:00 · Soir 18:00 – 00:00. Modifiable
            manuellement jour par jour.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {days.map((day) => (
            <div
              key={day.index}
              className="bg-slate-50 dark:bg-[#0B0F19] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5"
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-1.5">
                {day.label}
              </div>
              {activeServices.map((srv) => {
                const cfg = getHalfDayConfig(day.index, srv);
                return (
                  <div key={srv} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        {srv === "MIDI"
                          ? settings.operationMode === "CONTINU"
                            ? "Continu"
                            : "Midi"
                          : "Soir"}
                      </span>
                      <button
                        onClick={() =>
                          updateHalfDayConfig(day.index, srv, {
                            isOpen: !cfg.isOpen,
                          })
                        }
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                          cfg.isOpen
                            ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700"
                        }`}
                      >
                        {cfg.isOpen ? "OUVERT" : "FERMÉ"}
                      </button>
                    </div>
                    {cfg.isOpen && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={cfg.startTime}
                          onChange={(e) =>
                            updateHalfDayConfig(day.index, srv, {
                              startTime: e.target.value,
                            })
                          }
                          className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-900 dark:text-white"
                        />
                        <span className="text-slate-600 text-xs">–</span>
                        <input
                          type="time"
                          value={cfg.endTime}
                          onChange={(e) =>
                            updateHalfDayConfig(day.index, srv, {
                              endTime: e.target.value,
                            })
                          }
                          className="w-full px-2 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Block 3: Minimum headcount targets per role */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Effectifs cibles minimums par service et par poste
          </h3>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Sert de référence pour les alertes de sous-effectif et le bouton «
            Combler les manques avec les Extras ».
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                <th className="py-2 pr-3 min-w-[140px]">Poste</th>
                {days.map((d) =>
                  activeServices.map((srv) => (
                    <th
                      key={`${d.index}_${srv}`}
                      className="px-1 py-2 text-center text-[10px] min-w-[54px]"
                    >
                      <div>{d.short}</div>
                      <div className="text-slate-500 font-normal">
                        {srv === "MIDI"
                          ? settings.operationMode === "CONTINU"
                            ? "C"
                            : "M"
                          : "S"}
                      </div>
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {allRoles.map((role) => (
                <tr
                  key={role.id}
                  className="border-b border-slate-200 dark:border-slate-800/60"
                >
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: role.color }}
                      />
                      <span className="font-medium text-slate-900 dark:text-white">
                        {role.name}
                      </span>
                      <span className="text-[9px] text-slate-500">
                        {role.department === "SALLE" ? "S" : "C"}
                      </span>
                    </div>
                  </td>
                  {days.map((d) =>
                    activeServices.map((srv) => {
                      const cfg = getHalfDayConfig(d.index, srv);
                      const val = cfg.requiredHeadcount[role.id] ?? 0;
                      return (
                        <td
                          key={`${d.index}_${srv}`}
                          className="px-1 py-1.5 text-center"
                        >
                          <input
                            type="number"
                            min="0"
                            max="20"
                            disabled={!cfg.isOpen}
                            value={cfg.isOpen ? val : 0}
                            onChange={(e) =>
                              updateHeadcount(
                                d.index,
                                srv,
                                role.id,
                                e.target.value,
                              )
                            }
                            aria-label={`Effectif ${role.name} ${d.short} ${srv}`}
                            className={`w-11 text-center py-1 rounded-lg border text-xs ${
                              cfg.isOpen
                                ? "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
                                : "bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-900 text-slate-400 dark:text-slate-700 cursor-not-allowed"
                            }`}
                          />
                        </td>
                      );
                    }),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Block 4: Manager role flags */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Postes de responsable
          </h3>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            Activez le badge « Responsable » sur les postes d'encadrement pour
            les filtrer facilement dans l'onglet Équipe.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {[...salleRoles, ...cuisineRoles].map((role) => {
            const active = Boolean(role.isManager);
            return (
              <label
                key={role.id}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-800 dark:text-indigo-200"
                    : "bg-slate-50 dark:bg-[#0B0F19] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) =>
                    updateRole(role.id, { isManager: e.target.checked })
                  }
                  className="rounded border-slate-400 accent-indigo-600"
                />
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: role.color }}
                />
                <span>{role.name}</span>
                <span className="text-[10px] opacity-70">
                  ({role.department === "CUISINE" ? "Cuisine" : "Salle"})
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
