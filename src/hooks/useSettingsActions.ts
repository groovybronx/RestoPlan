import type { Database, HalfDayConfig, ServiceType, Settings } from "../types";
import type { ShowToast } from "./useToast";

const MAX_HEADCOUNT = 20;

interface UseSettingsActionsParams {
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  showToast: ShowToast;
}

export function useSettingsActions({
  setDb,
  showToast,
}: UseSettingsActionsParams) {
  const updateSettings = (patch: Partial<Settings>): void => {
    setDb((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const updateHalfDayConfig = (
    dayOfWeek: number,
    service: ServiceType,
    patch: Partial<HalfDayConfig>,
  ): void => {
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        scheduleConfig: prev.settings.scheduleConfig.map((c) =>
          c.dayOfWeek === dayOfWeek && c.service === service
            ? { ...c, ...patch }
            : c,
        ),
      },
    }));
  };

  const updateHeadcount = (
    dayOfWeek: number,
    service: ServiceType,
    roleId: string,
    value: string,
  ): void => {
    const parsed = value.trim() === "" ? 0 : Number(value);
    if (!Number.isFinite(parsed)) {
      showToast("Effectif invalide : saisissez un nombre.", "error");
      return;
    }
    const num = Math.max(0, Math.min(MAX_HEADCOUNT, Math.round(parsed)));
    setDb((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        scheduleConfig: prev.settings.scheduleConfig.map((c) =>
          c.dayOfWeek === dayOfWeek && c.service === service
            ? {
                ...c,
                requiredHeadcount: { ...c.requiredHeadcount, [roleId]: num },
              }
            : c,
        ),
      },
    }));
  };

  return { updateSettings, updateHalfDayConfig, updateHeadcount };
}
