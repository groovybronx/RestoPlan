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
import type { UndoControls } from "./useUndoableDb";

interface UseSettingsActionsParams {
  setDb: React.Dispatch<React.SetStateAction<Database>>;
  showToast: ShowToast;
  pushUndo: UndoControls["pushUndo"];
  undoAction: { label: string; onClick: () => void };
}

export function useSettingsActions({
  setDb,
  showToast,
  pushUndo,
  undoAction,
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
    pushUndo();
    setDb((prev) => ({
      ...prev,
      shiftTemplates: (prev.shiftTemplates ?? []).filter(
        (t) => t.id !== templateId,
      ),
    }));
    showToast("Modèle de shift supprimé.", "info", undoAction);
  };

  return {
    updateSettings,
    updateHalfDayConfig,
    updateRole,
    addShiftTemplate,
    deleteShiftTemplate,
  };
}
