import {
  BookmarkPlus,
  Check,
  Clock,
  Copy,
  Plus,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { TEMPLATE_COLOR_PALETTE } from "../../domain/weekTemplates";
import type { WeekTemplate } from "../../types";
import { formatHours } from "../../utils/time";

interface StudioToolbarProps {
  templates: WeekTemplate[];
  selectedTemplate: WeekTemplate | null;
  confirmDeleteId: string | null;
  workedWeekShiftCount: number;
  templateHours: number;
  contractCapacity: number;
  deltaHours: number;
  onSelectTemplate: (templateId: string) => void;
  onCreateBlank: () => void;
  onImportCurrentWeek: () => void;
  onUpdateSelected: (updater: (tpl: WeekTemplate) => WeekTemplate) => void;
  onSetDefaultTemplate: (templateId: string) => void;
  onDuplicateTemplate: (templateId: string) => void;
  onRequestDelete: (templateId: string | null) => void;
  onConfirmDelete: (templateId: string) => void;
}

export function StudioToolbar({
  templates,
  selectedTemplate,
  confirmDeleteId,
  workedWeekShiftCount,
  templateHours,
  contractCapacity,
  deltaHours,
  onSelectTemplate,
  onCreateBlank,
  onImportCurrentWeek,
  onUpdateSelected,
  onSetDefaultTemplate,
  onDuplicateTemplate,
  onRequestDelete,
  onConfirmDelete,
}: StudioToolbarProps) {
  return (
    <>
      {/* Template selector strip */}
      <div className="rp-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {templates.map((tpl) => {
            const isSelected = selectedTemplate?.id === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectTemplate(tpl.id)}
                className={`h-8 px-3 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-colors ${
                  isSelected
                    ? "border-accent bg-accent/15 text-fg"
                    : "border-border bg-surface text-fg-secondary hover:bg-hover"
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: tpl.color }}
                />
                <span>{tpl.name}</span>
                {tpl.isDefault && (
                  <Star className="w-3 h-3 text-warning fill-warning shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCreateBlank}
            className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nouveau modèle vierge
          </button>
          <button
            type="button"
            onClick={onImportCurrentWeek}
            disabled={workedWeekShiftCount === 0}
            title={
              workedWeekShiftCount === 0
                ? "Aucun créneau sur la semaine courante du planning"
                : "Créer un modèle à partir de la semaine affichée dans le planning"
            }
            className="h-8 px-3 rounded-lg border border-border bg-surface hover:bg-hover disabled:opacity-40 text-xs font-medium text-fg-secondary flex items-center gap-1.5 transition-colors"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Importer semaine active
          </button>
        </div>
      </div>

      {selectedTemplate && (
        <>
          {/* Selected template metadata + actions */}
          <div className="rp-card p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <input
                type="text"
                aria-label="Nom du modèle"
                value={selectedTemplate.name}
                onChange={(e) =>
                  onUpdateSelected((tpl) => ({ ...tpl, name: e.target.value }))
                }
                className="h-9 px-3 rounded-lg bg-subtle border border-border text-sm font-bold text-fg focus:outline-none focus:ring-2 focus:ring-accent/40 w-56"
              />
              <input
                type="text"
                aria-label="Description du modèle"
                value={selectedTemplate.description ?? ""}
                onChange={(e) =>
                  onUpdateSelected((tpl) => ({
                    ...tpl,
                    description: e.target.value || undefined,
                  }))
                }
                placeholder="Description (ex. Terrasse ouverte, 7j/7…)"
                className="h-9 px-3 rounded-lg bg-subtle border border-border text-xs text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40 flex-1 min-w-[180px]"
              />
              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Couleur du modèle"
              >
                {TEMPLATE_COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      onUpdateSelected((tpl) => ({ ...tpl, color: c }))
                    }
                    aria-label={`Choisir la couleur ${c}`}
                    style={{ backgroundColor: c }}
                    className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform ${
                      selectedTemplate.color === c
                        ? "ring-2 ring-offset-2 ring-offset-surface ring-fg scale-110"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  >
                    {selectedTemplate.color === c && (
                      <Check className="w-3 h-3 text-white" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!selectedTemplate.isDefault && (
                <button
                  type="button"
                  onClick={() => onSetDefaultTemplate(selectedTemplate.id)}
                  className="h-8 px-2.5 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover flex items-center gap-1.5"
                >
                  <Star className="w-3.5 h-3.5 text-warning" />
                  Définir par défaut
                </button>
              )}
              <button
                type="button"
                onClick={() => onDuplicateTemplate(selectedTemplate.id)}
                className="h-8 px-2.5 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                Dupliquer
              </button>
              {!selectedTemplate.isDefault &&
                (confirmDeleteId === selectedTemplate.id ? (
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg rp-alert-danger">
                    <span className="text-[11px] font-medium text-danger-fg">
                      Supprimer ?
                    </span>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(null)}
                      className="text-[11px] px-1.5 py-0.5 rounded text-fg-secondary hover:bg-hover"
                    >
                      Non
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmDelete(selectedTemplate.id)}
                      className="text-[11px] px-1.5 py-0.5 rounded bg-danger text-white font-semibold"
                    >
                      Oui
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequestDelete(selectedTemplate.id)}
                    aria-label={`Supprimer le modèle ${selectedTemplate.name}`}
                    className="h-8 px-2.5 rounded-lg border border-border text-xs font-medium text-danger-fg hover:bg-danger-soft flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer
                  </button>
                ))}
            </div>
          </div>

          {/* Live capacity bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rp-card p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] text-fg-muted">
                  Volume horaire du modèle
                </div>
                <div className="text-sm font-bold text-fg">
                  {formatHours(templateHours)}{" "}
                  <span className="text-xs font-normal text-fg-muted">
                    ({selectedTemplate.shifts.length} créneaux)
                  </span>
                </div>
              </div>
            </div>
            <div className="rp-card p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg rp-icon-box-success">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] text-fg-muted">
                  Capacité contrats équipe
                </div>
                <div className="text-sm font-bold text-fg">
                  {formatHours(contractCapacity)} / sem.
                </div>
              </div>
            </div>
            <div
              className={`rp-card p-3 flex items-center justify-between ${
                deltaHours > 0
                  ? "border-warning-border bg-warning-soft"
                  : "border-success-border bg-success-soft"
              }`}
            >
              <div>
                <div className="text-[11px] text-fg-muted">
                  {deltaHours > 0
                    ? "Extras / saisonniers à prévoir"
                    : "Marge contrats disponible"}
                </div>
                <div
                  className={`text-sm font-bold ${
                    deltaHours > 0 ? "text-warning-fg" : "text-success-fg"
                  }`}
                >
                  {deltaHours > 0
                    ? `+${formatHours(deltaHours)} / sem.`
                    : `${formatHours(Math.abs(deltaHours))} / sem.`}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
