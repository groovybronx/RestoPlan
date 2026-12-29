import { Modal } from "./Modal";
import { AlertTriangle, Check, X, Zap } from "lucide-react";
import type { ScheduleAlert } from "../types";

interface AlertsDrawerProps {
  alerts: ScheduleAlert[];
  onClose: () => void;
  enableDailyRestRule: boolean;
  minWeeklyRestDays: number;
}

export function AlertsDrawer({
  alerts,
  onClose,
  enableDailyRestRule,
  minWeeklyRestDays,
}: AlertsDrawerProps) {
  return (
    <Modal onClose={onClose} titleId="alerts-drawer-title" variant="drawer">
      <div className="w-full max-w-md bg-[#111827] border-l border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h3 id="alerts-drawer-title" className="text-sm font-bold text-white">
              Alertes métier ({alerts.length})
            </h3>
          </div>
          <button
            aria-label="Fermer"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-[#0B0F19] border-b border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
          <span>
            Repos quotidien 11h :{" "}
            <strong className="text-slate-200">
              {enableDailyRestRule ? "Activé" : "Désactivé"}
            </strong>
          </span>
          <span>
            Repos hebdo min. :{" "}
            <strong className="text-slate-200">{minWeeklyRestDays}j</strong>
          </span>
        </div>

        <div className="p-4 space-y-2.5 overflow-y-auto flex-1">
          {alerts.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <Check className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-white">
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
                className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                  alert.severity === "ERROR"
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-200"
                }`}
              >
                <Zap
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    alert.severity === "ERROR"
                      ? "text-rose-400"
                      : "text-amber-400"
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
