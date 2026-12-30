import { ShieldAlert } from "lucide-react";
import type { Settings } from "../../types";

interface HcrRulesCardProps {
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
}

interface ToggleSwitchProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
}

function ToggleSwitch({ checked, onToggle, ariaLabel }: ToggleSwitchProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={`w-12 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
        checked ? "bg-indigo-600" : "bg-border-strong"
      }`}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
    >
      <div
        className={`w-5 h-5 rounded-full bg-white transition-transform ${
          checked ? "translate-x-6" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export function HcrRulesCard({ settings, updateSettings }: HcrRulesCardProps) {
  return (
    <div className="rp-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-400" />
        <h3 className="text-sm font-bold text-fg">
          Règles de vigilance (Alertes visuelles uniquement)
        </h3>
      </div>

      <div className="p-3.5 rounded-xl bg-subtle border border-border space-y-2.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-fg">
              Repos quotidien minimum ({settings.minDailyRestHours}h)
            </div>
            <div className="text-[11px] text-fg-muted">
              Alerte si moins de {settings.minDailyRestHours}h entre la fin du
              soir et le midi suivant (pauses incluses).
            </div>
          </div>
          <ToggleSwitch
            checked={settings.enableDailyRestRule}
            onToggle={() =>
              updateSettings({
                enableDailyRestRule: !settings.enableDailyRestRule,
              })
            }
            ariaLabel={`Activer la règle de repos quotidien de ${settings.minDailyRestHours}h`}
          />
        </div>
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/80 text-xs">
          <label htmlFor="min-daily-rest-hours" className="text-fg-muted">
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
            className="w-20 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs text-fg text-right"
          />
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-subtle border border-border space-y-2.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-fg">
              Amplitude journalière maximale ({settings.maxDailyAmplitudeHours}
              h)
            </div>
            <div className="text-[11px] text-fg-muted">
              Écart max entre la 1re entrée et la dernière sortie du jour
              (pauses et coupures incluses).
            </div>
          </div>
          <ToggleSwitch
            checked={settings.enableDailyAmplitudeRule}
            onToggle={() =>
              updateSettings({
                enableDailyAmplitudeRule: !settings.enableDailyAmplitudeRule,
              })
            }
            ariaLabel={`Activer la règle d'amplitude journalière maximale de ${settings.maxDailyAmplitudeHours}h`}
          />
        </div>
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/80 text-xs">
          <label htmlFor="max-daily-amplitude-hours" className="text-fg-muted">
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
            className="w-20 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs text-fg text-right"
          />
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-subtle border border-border space-y-2.5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-fg">
              Pause repas déduite par shift ({settings.defaultBreakMinutes} min)
            </div>
            <div className="text-[11px] text-fg-muted">
              Appliquée 1 fois par shift travaillé (modifiable au cas par cas
              dans la modale de shift).
            </div>
          </div>
          <ToggleSwitch
            checked={settings.enableMealBreak}
            onToggle={() =>
              updateSettings({
                enableMealBreak: !settings.enableMealBreak,
              })
            }
            ariaLabel="Activer la déduction automatique de la pause repas"
          />
        </div>
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/80 text-xs">
          <label htmlFor="default-break-minutes" className="text-fg-muted">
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
            className="w-20 px-2.5 py-1 rounded-lg bg-surface border border-border text-xs text-fg text-right"
          />
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-subtle border border-border space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-fg">
              Repos hebdomadaire minimum
            </div>
            <div className="text-[11px] text-fg-muted">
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
        <div className="flex items-center justify-between pt-2 border-t border-border/80">
          <div>
            <div className="text-xs font-semibold text-fg">
              Imposer des jours de repos consécutifs
            </div>
            <div className="text-[11px] text-fg-muted">
              Bloque la planification auto si le bloc de repos continu est
              inférieur à {settings.minWeeklyRestDays} j
            </div>
          </div>
          <ToggleSwitch
            checked={settings.requireConsecutiveRestDays}
            onToggle={() =>
              updateSettings({
                requireConsecutiveRestDays:
                  !settings.requireConsecutiveRestDays,
              })
            }
            ariaLabel="Imposer des jours de repos consécutifs"
          />
        </div>
      </div>
    </div>
  );
}
