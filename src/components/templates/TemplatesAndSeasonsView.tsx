import { CalendarDays, LayoutTemplate } from "lucide-react";
import { useState } from "react";
import type {
  Database,
  Role,
  RolesMap,
  ServiceType,
  Shift,
  WeekTemplate,
} from "../../types";
import { AnnualSeasonsCalendar } from "./AnnualSeasonsCalendar";
import { TemplateStudioView } from "./TemplateStudioView";

type SubView = "studio" | "calendar";

interface TemplatesAndSeasonsViewProps {
  db: Database;
  activeServices: ServiceType[];
  rolesMap: RolesMap;
  salleRoles: Role[];
  cuisineRoles: Role[];
  weekShifts: Shift[];
  onUpsertTemplate: (template: WeekTemplate) => void;
  onSaveFromCurrentWeek: (
    name: string,
    description?: string,
  ) => WeekTemplate | null;
  onDuplicateTemplate: (templateId: string) => WeekTemplate | null;
  onSetDefaultTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onAssignWeeks: (weekKeys: string[], templateId: string | null) => void;
  onJumpToWeek: (date: Date) => void;
}

export function TemplatesAndSeasonsView({
  db,
  activeServices,
  rolesMap,
  salleRoles,
  cuisineRoles,
  weekShifts,
  onUpsertTemplate,
  onSaveFromCurrentWeek,
  onDuplicateTemplate,
  onSetDefaultTemplate,
  onDeleteTemplate,
  onAssignWeeks,
  onJumpToWeek,
}: TemplatesAndSeasonsViewProps) {
  const [subView, setSubView] = useState<SubView>("studio");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-fg">Modèles & Saisons</h2>
          <p className="text-xs text-fg-muted">
            Construisez vos semaines types par glisser-déposer et planifiez vos
            saisons sur l&apos;année pour anticiper vos besoins en personnel.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Vues Modèles et Saisons"
          className="inline-flex rounded-xl border border-border bg-surface p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === "studio"}
            onClick={() => setSubView("studio")}
            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              subView === "studio"
                ? "bg-accent text-on-solid shadow-sm"
                : "text-fg-secondary hover:bg-hover"
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            Atelier de modèles
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === "calendar"}
            onClick={() => setSubView("calendar")}
            className={`h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              subView === "calendar"
                ? "bg-accent text-on-solid shadow-sm"
                : "text-fg-secondary hover:bg-hover"
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Calendrier annuel
          </button>
        </div>
      </div>

      {subView === "studio" ? (
        <TemplateStudioView
          db={db}
          activeServices={activeServices}
          rolesMap={rolesMap}
          salleRoles={salleRoles}
          cuisineRoles={cuisineRoles}
          weekShifts={weekShifts}
          onUpsertTemplate={onUpsertTemplate}
          onSaveFromCurrentWeek={onSaveFromCurrentWeek}
          onDuplicateTemplate={onDuplicateTemplate}
          onSetDefaultTemplate={onSetDefaultTemplate}
          onDeleteTemplate={onDeleteTemplate}
        />
      ) : (
        <AnnualSeasonsCalendar
          db={db}
          activeServices={activeServices}
          rolesMap={rolesMap}
          onAssignWeeks={onAssignWeeks}
          onJumpToWeek={onJumpToWeek}
        />
      )}
    </div>
  );
}
