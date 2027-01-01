import { Clock, Pencil, Trash2 } from "lucide-react";
import { getWeekTemplateTotalHours } from "../../domain/weekTemplates";
import type { Settings, WeekTemplate } from "../../types";
import { DEFAULT_LOCALE, formatHours } from "../../utils/time";

function formatCreatedDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString(DEFAULT_LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

interface WeekTemplatesSidebarProps {
  templates: WeekTemplate[];
  settings: Settings;
  selectedId: string | null;
  editingId: string | null;
  editName: string;
  editDescription: string;
  confirmDeleteId: string | null;
  onSelect: (templateId: string) => void;
  onStartRename: (template: WeekTemplate) => void;
  onEditNameChange: (value: string) => void;
  onEditDescriptionChange: (value: string) => void;
  onSubmitRename: (event: React.FormEvent<HTMLFormElement>) => void;
  onCancelRename: () => void;
  onRequestDelete: (templateId: string | null) => void;
  onConfirmDelete: (templateId: string) => void;
}

export function WeekTemplatesSidebar({
  templates,
  settings,
  selectedId,
  editingId,
  editName,
  editDescription,
  confirmDeleteId,
  onSelect,
  onStartRename,
  onEditNameChange,
  onEditDescriptionChange,
  onSubmitRename,
  onCancelRename,
  onRequestDelete,
  onConfirmDelete,
}: WeekTemplatesSidebarProps) {
  return (
    <aside className="border-b lg:border-b-0 lg:border-r border-border overflow-y-auto p-3 space-y-2 bg-subtle/30">
      {templates.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-border text-center space-y-1.5">
          <p className="text-xs font-semibold text-fg">
            Aucun emploi du temps type
          </p>
          <p className="text-[11px] text-fg-muted">
            Enregistrez la semaine affichée pour pouvoir la prévisualiser et la
            réappliquer en un clic.
          </p>
        </div>
      ) : (
        templates.map((tpl) => {
          const isSelected = selectedId === tpl.id;
          const totalHours = getWeekTemplateTotalHours(
            tpl,
            settings.enableMealBreak,
            settings.defaultBreakMinutes,
          );

          if (editingId === tpl.id) {
            return (
              <form
                key={tpl.id}
                onSubmit={onSubmitRename}
                className="p-3 rounded-xl border border-accent bg-surface space-y-2"
              >
                <input
                  type="text"
                  required
                  aria-label="Nouveau nom du modèle"
                  value={editName}
                  onChange={(e) => onEditNameChange(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-lg bg-subtle border border-border text-xs text-fg focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
                <input
                  type="text"
                  aria-label="Nouvelle description du modèle"
                  value={editDescription}
                  onChange={(e) => onEditDescriptionChange(e.target.value)}
                  placeholder="Description (optionnel)"
                  className="w-full h-8 px-2.5 rounded-lg bg-subtle border border-border text-xs text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={onCancelRename}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium text-fg-secondary hover:bg-hover"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-md bg-accent text-white text-[11px] font-semibold"
                  >
                    Valider
                  </button>
                </div>
              </form>
            );
          }

          return (
            <div
              key={tpl.id}
              className={`rounded-xl border transition-colors ${
                isSelected
                  ? "border-accent bg-accent/10"
                  : "border-border bg-surface hover:bg-hover/60"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(tpl.id)}
                className="w-full text-left p-3 pb-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-fg leading-snug">
                    {tpl.name}
                  </span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-subtle text-fg-secondary shrink-0">
                    {tpl.shifts.length} cr.
                  </span>
                </div>
                {tpl.description && (
                  <p className="text-[11px] text-fg-muted mt-0.5 line-clamp-2">
                    {tpl.description}
                  </p>
                )}
                <div className="flex items-center gap-2.5 mt-2 text-[10px] text-fg-muted">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatHours(totalHours)}
                  </span>
                  <span>{formatCreatedDate(tpl.createdAt)}</span>
                </div>
              </button>

              <div className="px-3 pb-2.5 pt-1 flex items-center justify-end gap-1 border-t border-border/50">
                {confirmDeleteId === tpl.id ? (
                  <div className="flex items-center gap-1.5 w-full justify-between">
                    <span className="text-[11px] text-danger-fg font-medium">
                      Supprimer ?
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRequestDelete(null)}
                        className="px-2 py-0.5 rounded text-[11px] text-fg-secondary hover:bg-hover"
                      >
                        Non
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfirmDelete(tpl.id)}
                        className="px-2 py-0.5 rounded bg-danger text-white text-[11px] font-semibold hover:brightness-95"
                      >
                        Oui
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onStartRename(tpl)}
                      aria-label={`Renommer le modèle ${tpl.name}`}
                      title="Renommer"
                      className="p-1 rounded-md text-fg-muted hover:text-fg hover:bg-hover transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(tpl.id)}
                      aria-label={`Supprimer le modèle ${tpl.name}`}
                      title="Supprimer"
                      className="p-1 rounded-md text-fg-muted hover:text-danger-fg hover:bg-danger-soft transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })
      )}
    </aside>
  );
}
