import { Modal, ModalHeader } from "./Modal";
import { AlertTriangle, Check, Zap } from "lucide-react";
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
      <div className="w-full max-w-md bg-surface border-l border-border h-full flex flex-col shadow-2xl">
        <ModalHeader
          titleId="alerts-drawer-title"
          leading={<AlertTriangle className="w-4 h-4 text-warning shrink-0" />}
          title={`Alertes métier (${alerts.length})`}
          onClose={onClose}
        />

        <div className="px-5 py-3 bg-subtle border-b border-border text-[11px] text-fg-muted flex flex-wrap items-center justify-between gap-2">
          <span>
            Repos {minDailyRestHours}h :{" "}
            <strong className="text-fg">
              {enableDailyRestRule ? "Activé" : "Désactivé"}
            </strong>
          </span>
          <span>
            Amplitude max {maxDailyAmplitudeHours}h :{" "}
            <strong className="text-fg">
              {enableDailyAmplitudeRule ? "Activée" : "Désactivée"}
            </strong>
          </span>
          <span>
            Repos hebdo min. :{" "}
            <strong className="text-fg">{minWeeklyRestDays}j</strong>
          </span>
        </div>

        <div className="p-4 space-y-2.5 overflow-y-auto flex-1">
          {alerts.length === 0 ? (
            <div className="text-center py-12 text-fg-muted">
              <Check className="w-10 h-10 text-success mx-auto mb-2" />
              <p className="text-sm font-semibold text-fg">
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
                    ? "rp-alert-danger"
                    : "rp-alert-warning"
                }`}
              >
                <Zap
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    alert.severity === "ERROR"
                      ? "text-danger-fg"
                      : "text-warning-fg"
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
