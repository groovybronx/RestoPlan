import { OperationModeSelector } from "../settings/OperationModeSelector";
import type { OnboardingSettingsDraft } from "./onboardingHelpers";

interface RestaurantStepProps {
  settings: OnboardingSettingsDraft;
  onChange: <K extends keyof OnboardingSettingsDraft>(
    key: K,
    value: OnboardingSettingsDraft[K],
  ) => void;
}

export function RestaurantStep({ settings, onChange }: RestaurantStepProps) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-fg-secondary mb-1.5">
          Nom du restaurant
        </label>
        <input
          type="text"
          autoFocus
          placeholder="Ex: Le Bistrot du Port"
          value={settings.restaurantName}
          onChange={(e) => onChange("restaurantName", e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-border-strong text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:border-accent"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-fg-secondary mb-1.5">
          Mode de service
        </label>
        <OperationModeSelector
          value={settings.operationMode}
          onChange={(mode) => onChange("operationMode", mode)}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 rounded-xl bg-subtle border border-border space-y-2">
          <div className="text-[11px] font-semibold text-fg-secondary">
            {settings.operationMode === "CONTINU"
              ? "Horaires service continu"
              : "Horaires Midi par défaut"}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              value={settings.defaultMidiStart}
              onChange={(e) => onChange("defaultMidiStart", e.target.value)}
              className="px-2 py-1.5 rounded-lg bg-surface border border-border-strong text-xs text-fg"
            />
            <input
              type="time"
              value={settings.defaultMidiEnd}
              onChange={(e) => onChange("defaultMidiEnd", e.target.value)}
              className="px-2 py-1.5 rounded-lg bg-surface border border-border-strong text-xs text-fg"
            />
          </div>
        </div>

        {settings.operationMode !== "CONTINU" && (
          <div className="p-3 rounded-xl bg-subtle border border-border space-y-2">
            <div className="text-[11px] font-semibold text-fg-secondary">
              Horaires Soir par défaut
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={settings.defaultSoirStart}
                onChange={(e) => onChange("defaultSoirStart", e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-surface border border-border-strong text-xs text-fg"
              />
              <input
                type="time"
                value={settings.defaultSoirEnd}
                onChange={(e) => onChange("defaultSoirEnd", e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-surface border border-border-strong text-xs text-fg"
              />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-subtle border border-border">
        <label className="flex items-center gap-2 text-xs text-fg-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={settings.enableDailyRestRule}
            onChange={(e) => onChange("enableDailyRestRule", e.target.checked)}
            className="rounded border-border-strong accent-accent"
          />
          Alerter si repos quotidien &lt; {settings.minDailyRestHours}h
        </label>
        <div className="flex items-center gap-1.5 text-xs text-fg-secondary">
          <span>Repos :</span>
          <input
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={settings.minDailyRestHours}
            onChange={(e) =>
              onChange("minDailyRestHours", Number(e.target.value))
            }
            className="w-14 px-2 py-1 rounded-lg bg-surface border border-border-strong text-xs text-fg text-center"
          />
          <span className="text-fg-muted">h</span>
        </div>
        <label className="flex items-center gap-2 text-xs text-fg-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={settings.enableDailyAmplitudeRule}
            onChange={(e) =>
              onChange("enableDailyAmplitudeRule", e.target.checked)
            }
            className="rounded border-border-strong accent-accent"
          />
          Amplitude max
        </label>
        <div className="flex items-center gap-1.5 text-xs text-fg-secondary">
          <input
            type="number"
            min={1}
            max={24}
            step={0.5}
            value={settings.maxDailyAmplitudeHours}
            onChange={(e) =>
              onChange("maxDailyAmplitudeHours", Number(e.target.value))
            }
            className="w-14 px-2 py-1 rounded-lg bg-surface border border-border-strong text-xs text-fg text-center"
          />
          <span className="text-fg-muted">h</span>
        </div>
        <label className="flex items-center gap-2 text-xs text-fg-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={settings.enableMealBreak}
            onChange={(e) => onChange("enableMealBreak", e.target.checked)}
            className="rounded border-border-strong accent-accent"
          />
          Pause repas
        </label>
        <div className="flex items-center gap-1.5 text-xs text-fg-secondary">
          <input
            type="number"
            min={0}
            max={180}
            step={5}
            value={settings.defaultBreakMinutes}
            onChange={(e) =>
              onChange("defaultBreakMinutes", Number(e.target.value))
            }
            className="w-14 px-2 py-1 rounded-lg bg-surface border border-border-strong text-xs text-fg text-center"
          />
          <span className="text-fg-muted">min</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-fg-secondary">
          <span>Repos hebdo min. :</span>
          <input
            type="number"
            min={0}
            max={3}
            value={settings.minWeeklyRestDays}
            onChange={(e) =>
              onChange("minWeeklyRestDays", Number(e.target.value))
            }
            className="w-14 px-2 py-1 rounded-lg bg-surface border border-border-strong text-xs text-fg text-center"
          />
          <span className="text-fg-muted">j</span>
        </div>
        <label className="flex items-center gap-2 text-xs text-fg-secondary cursor-pointer w-full">
          <input
            type="checkbox"
            checked={settings.requireConsecutiveRestDays}
            onChange={(e) =>
              onChange("requireConsecutiveRestDays", e.target.checked)
            }
            className="rounded border-border-strong accent-accent"
          />
          Exiger que les jours de repos soient consécutifs
        </label>
      </div>
    </div>
  );
}
