import type {
  Database,
  HalfDayConfig,
  Role,
  ServiceType,
  Settings,
  ShiftTemplate,
} from "../types";
import { generateId } from "../utils/time";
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

  const updateRole = (roleId: string, patch: Partial<Role>): void => {
    setDb((prev) => ({
      ...prev,
      roles: prev.roles.map((r) => (r.id === roleId ? { ...r, ...patch } : r)),
    }));
  };

  const addShiftTemplate = (template: Omit<ShiftTemplate, "id">): void => {
    const trimmedName = template.name.trim();
    if (!trimmedName) {
      showToast("Veuillez saisir un nom pour le modèle de shift.", "error");
      return;
    }
    const created: ShiftTemplate = {
      ...template,
      id: generateId("tpl"),
      name: trimmedName,
    };
    setDb((prev) => ({
      ...prev,
      shiftTemplates: [...(prev.shiftTemplates ?? []), created],
    }));
    showToast(`Modèle « ${trimmedName} » enregistré.`);
  };

  const deleteShiftTemplate = (templateId: string): void => {
    setDb((prev) => ({
      ...prev,
      shiftTemplates: (prev.shiftTemplates ?? []).filter(
        (t) => t.id !== templateId,
      ),
    }));
    showToast("Modèle de shift supprimé.", "info");
  };

  return {
    updateSettings,
    updateHalfDayConfig,
    updateHeadcount,
    updateRole,
    addShiftTemplate,
    deleteShiftTemplate,
  };
}
