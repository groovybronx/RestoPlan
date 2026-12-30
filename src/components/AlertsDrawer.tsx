import { Modal } from "./Modal";
import { AlertTriangle, Check, X, Zap } from "lucide-react";
import type { ScheduleAlert } from "../types";

interface AlertsDrawerProps {
  alerts: ScheduleAlert[];
  onClose: () => void;
  enableDailyRestRule: boolean;
  minDailyRestHours: number;
  enableDailyAmplitudeRule: boolean;
  maxDailyAmplitudeHours: number;
  minWeeklyRestDays: number;
}

export function AlertsDrawer({
  alerts,
  onClose,
  enableDailyRestRule,
  minDailyRestHours,
  enableDailyAmplitudeRule,
  maxDailyAmplitudeHours,
  minWeeklyRestDays,
}: AlertsDrawerProps) {
  return (
    <Modal onClose={onClose} titleId="alerts-drawer-title" variant="drawer">
      <div className="w-full max-w-md bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3
              id="alerts-drawer-title"
              className="text-sm font-bold text-slate-900 dark:text-white"
            >
              Alertes métier ({alerts.length})
            </h3>
          </div>
          <button
            aria-label="Fermer"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-slate-50 dark:bg-[#0B0F19] border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Repos {minDailyRestHours}h :{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {enableDailyRestRule ? "Activé" : "Désactivé"}
            </strong>
          </span>
          <span>
            Amplitude max {maxDailyAmplitudeHours}h :{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {enableDailyAmplitudeRule ? "Activée" : "Désactivée"}
            </strong>
          </span>
          <span>
            Repos hebdo min. :{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {minWeeklyRestDays}j
            </strong>
          </span>
        </div>

        <div className="p-4 space-y-2.5 overflow-y-auto flex-1">
          {alerts.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <Check className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Aucune alerte détectée
              </p>
              <p className="text-xs mt-1">
                Tous les effectifs et plafonds configurés sont respectés.
              </p>
            </div>
          ) : (
            alerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2.5 ${
                  alert.severity === "ERROR"
                    ? "bg-rose-50 border-rose-300 text-rose-900 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200"
                    : "bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-200"
                }`}
              >
                <Zap
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    alert.severity === "ERROR"
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-amber-600 dark:text-amber-400"
                  }`}
                />
                <div>{alert.message}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
