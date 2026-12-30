import type { HalfDayConfigGetter } from "../../domain/analytics";
import type {
  DayInfo,
  HalfDayConfig,
  OperationMode,
  ServiceType,
} from "../../types";

interface OpeningHoursSectionProps {
  operationMode: OperationMode;
  days: DayInfo[];
  activeServices: ServiceType[];
  getHalfDayConfig: HalfDayConfigGetter;
  updateHalfDayConfig: (
    dayOfWeek: number,
    service: ServiceType,
    patch: Partial<HalfDayConfig>,
  ) => void;
}

export function OpeningHoursSection({
  operationMode,
  days,
  activeServices,
  getHalfDayConfig,
  updateHalfDayConfig,
}: OpeningHoursSectionProps) {
  return (
    <div className="rp-card p-5 space-y-4">
      <div>
        <h3 className="text-sm font-bold text-fg">
          Ouverture / Fermeture & Horaires par demi-journée
        </h3>
        <p className="text-[11px] text-fg-muted">
          Défaut : Midi 10:30 – 15:00 · Soir 18:00 – 00:00. Modifiable
          manuellement jour par jour.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {days.map((day) => (
          <div key={day.index} className="rp-card-subtle p-3 space-y-2.5">
            <div className="text-xs font-bold text-fg border-b border-border pb-1.5">
              {day.label}
            </div>
            {activeServices.map((srv) => {
              const cfg = getHalfDayConfig(day.index, srv);
              return (
                <div key={srv} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-fg-secondary">
                      {srv === "MIDI"
                        ? operationMode === "CONTINU"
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
                          : "bg-muted text-slate-500 border-border-strong"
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
                        className="w-full px-2 py-1 rounded-lg bg-surface border border-border text-[11px] text-fg"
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
                        className="w-full px-2 py-1 rounded-lg bg-surface border border-border text-[11px] text-fg"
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
  );
}
