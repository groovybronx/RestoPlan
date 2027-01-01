import { BookmarkPlus, CalendarRange, Check } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import type { HalfDayConfigGetter } from "../domain/analytics";
import {
  previewWeekTemplateApplication,
  type SkippedAbsenceEntry,
} from "../domain/weekTemplates";
import type {
  Database,
  DateInfo,
  RolesMap,
  ServiceType,
  Shift,
  UnderstaffedSlot,
  WeekTemplate,
} from "../types";
import { employeeSlotKey } from "../utils/keys";
import { Modal, ModalHeader } from "./Modal";
import {
  type PreviewEmployeeRow,
  WeekTemplatePreviewPanel,
} from "./week-templates/WeekTemplatePreviewPanel";
import { WeekTemplatesSidebar } from "./week-templates/WeekTemplatesSidebar";

interface WeekTemplatesModalProps {
  db: Database;
  activeMonday: Date;
  weekDates: DateInfo[];
  weekShifts: Shift[];
  periodLabel: string;
  activeServices: ServiceType[];
  rolesMap: RolesMap;
  isWeekPublished: boolean;
  hasLockedDates: boolean;
  getHalfDayConfig: HalfDayConfigGetter;
  onSaveTemplate: (name: string, description?: string) => WeekTemplate | null;
  onRenameTemplate: (
    templateId: string,
    name: string,
    description?: string,
  ) => boolean;
  onDeleteTemplate: (templateId: string) => void;
  onApplyTemplate: (template: WeekTemplate) => Promise<boolean>;
  onClose: () => void;
}

export function WeekTemplatesModal({
  db,
  activeMonday,
  weekDates,
  weekShifts,
  periodLabel,
  activeServices,
  rolesMap,
  isWeekPublished,
  hasLockedDates,
  getHalfDayConfig,
  onSaveTemplate,
  onRenameTemplate,
  onDeleteTemplate,
  onApplyTemplate,
  onClose,
}: WeekTemplatesModalProps) {
  const templates = useMemo(() => db.weekTemplates ?? [], [db.weekTemplates]);
  const workedWeekShiftCount = useMemo(
    () => weekShifts.filter((s) => s.status === "WORKED").length,
    [weekShifts],
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    templates[0]?.id ?? null,
  );
  const [showCreateForm, setShowCreateForm] = useState<boolean>(
    templates.length === 0,
  );
  const [newName, setNewName] = useState<string>("");
  const [newDescription, setNewDescription] = useState<string>("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [editDescription, setEditDescription] = useState<string>("");

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0] ?? null,
    [templates, selectedId],
  );

  const preview = useMemo(() => {
    if (!selectedTemplate) return null;
    return previewWeekTemplateApplication({
      template: selectedTemplate,
      db,
      activeMonday,
      weekDates,
      activeServices,
    });
  }, [selectedTemplate, db, activeMonday, weekDates, activeServices]);

  const employeeRows = useMemo<PreviewEmployeeRow[]>(() => {
    if (!selectedTemplate) return [];
    const employeeById = new Map(db.employees.map((e) => [e.id, e]));
    const rowsById = new Map<string, PreviewEmployeeRow>();

    for (const shift of selectedTemplate.shifts) {
      if (!shift.employeeId) continue;
      let row = rowsById.get(shift.employeeId);
      if (!row) {
        const emp = employeeById.get(shift.employeeId);
        row = {
          employeeId: shift.employeeId,
          label: emp
            ? `${emp.firstName} ${emp.lastName}`.trim()
            : "Équipier supprimé",
          status: !emp ? "missing" : emp.active ? "active" : "inactive",
          shiftsByDay: new Map(),
        };
        rowsById.set(shift.employeeId, row);
      }
      const list = row.shiftsByDay.get(shift.dayOfWeek) ?? [];
      list.push(shift);
      row.shiftsByDay.set(shift.dayOfWeek, list);
    }

    return Array.from(rowsById.values()).sort((a, b) => {
      if (a.status === "active" && b.status !== "active") return -1;
      if (a.status !== "active" && b.status === "active") return 1;
      return a.label.localeCompare(b.label, "fr");
    });
  }, [selectedTemplate, db.employees]);

  const skippedAbsenceLookup = useMemo(() => {
    const map = new Map<string, SkippedAbsenceEntry>();
    if (!preview) return map;
    for (const entry of preview.skippedAbsences) {
      if (!entry.shift.employeeId) continue;
      const key = employeeSlotKey(
        entry.shift.employeeId,
        entry.shift.dayOfWeek,
        entry.shift.service,
      );
      map.set(key, entry);
    }
    return map;
  }, [preview]);

  const understaffedByDate = useMemo(() => {
    const map = new Map<string, UnderstaffedSlot[]>();
    if (!preview) return map;
    for (const slot of preview.analytics.understaffedSlots) {
      const list = map.get(slot.dateIso) ?? [];
      list.push(slot);
      map.set(slot.dateIso, list);
    }
    return map;
  }, [preview]);

  const cannotApplyReason = isWeekPublished
    ? "Cette semaine est publiée et verrouillée. Repassez en brouillon pour appliquer un modèle."
    : hasLockedDates
      ? "Une ou plusieurs journées de cette semaine sont verrouillées. Déverrouillez-les avant d'appliquer un modèle."
      : null;

  const handleCreateSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const created = onSaveTemplate(newName, newDescription);
    if (!created) return;
    setSelectedId(created.id);
    setNewName("");
    setNewDescription("");
    setShowCreateForm(false);
  };

  const startRename = (tpl: WeekTemplate): void => {
    setEditingId(tpl.id);
    setEditName(tpl.name);
    setEditDescription(tpl.description ?? "");
    setConfirmDeleteId(null);
  };

  const handleRenameSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!editingId) return;
    if (onRenameTemplate(editingId, editName, editDescription)) {
      setEditingId(null);
    }
  };

  const handleConfirmDelete = (templateId: string): void => {
    onDeleteTemplate(templateId);
    setConfirmDeleteId(null);
    if (selectedId === templateId) {
      const remaining = templates.filter((t) => t.id !== templateId);
      setSelectedId(remaining[0]?.id ?? null);
    }
  };

  const handleApplyClick = async (): Promise<void> => {
    if (!selectedTemplate || cannotApplyReason) return;
    setIsApplying(true);
    try {
      const applied = await onApplyTemplate(selectedTemplate);
      if (applied) onClose();
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <Modal onClose={onClose} titleId="week-templates-title">
      <div className="w-full max-w-6xl max-h-[90vh] rp-modal-panel flex flex-col overflow-hidden">
        <ModalHeader
          titleId="week-templates-title"
          leading={
            <div className="w-9 h-9 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
              <CalendarRange className="w-5 h-5" />
            </div>
          }
          title="Emplois du temps types"
          titleClassName="text-base font-bold text-fg truncate"
          subtitle={`Semaine cible : ${periodLabel}`}
          subtitleClassName="text-xs text-fg-muted truncate"
          closeLabel="Fermer la fenêtre des emplois du temps types"
          onClose={onClose}
          actions={
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              disabled={workedWeekShiftCount === 0}
              title={
                workedWeekShiftCount === 0
                  ? "Ajoutez au moins un créneau travaillé sur cette semaine pour créer un modèle"
                  : "Enregistrer la semaine affichée comme emploi du temps type"
              }
              className="h-8 px-3 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Enregistrer cette semaine
            </button>
          }
        />

        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            className="px-5 py-3.5 bg-subtle/60 border-b border-border flex flex-wrap items-end gap-3 shrink-0"
          >
            <div className="flex-1 min-w-[200px]">
              <label
                htmlFor="wtpl-name-input"
                className="block text-[11px] font-semibold text-fg-secondary mb-1"
              >
                Nom du modèle *
              </label>
              <input
                id="wtpl-name-input"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex. Rotation A, Haute saison, Terrasse…"
                className="w-full h-9 px-3 rounded-lg bg-surface border border-border text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div className="flex-1 min-w-[220px]">
              <label
                htmlFor="wtpl-desc-input"
                className="block text-[11px] font-semibold text-fg-secondary mb-1"
              >
                Description (optionnel)
              </label>
              <input
                id="wtpl-desc-input"
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Ex. Équipe complète week-end pair"
                className="w-full h-9 px-3 rounded-lg bg-surface border border-border text-sm text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={!newName.trim() || workedWeekShiftCount === 0}
                className="h-9 px-3.5 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                Enregistrer ({workedWeekShiftCount} créneau
                {workedWeekShiftCount > 1 ? "x" : ""})
              </button>
              {templates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="h-9 px-3 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover transition-colors"
                >
                  Annuler
                </button>
              )}
            </div>
          </form>
        )}

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[280px_1fr] overflow-hidden">
          <WeekTemplatesSidebar
            templates={templates}
            settings={db.settings}
            selectedId={selectedTemplate?.id ?? null}
            editingId={editingId}
            editName={editName}
            editDescription={editDescription}
            confirmDeleteId={confirmDeleteId}
            onSelect={(id) => {
              setSelectedId(id);
              setConfirmDeleteId(null);
            }}
            onStartRename={startRename}
            onEditNameChange={setEditName}
            onEditDescriptionChange={setEditDescription}
            onSubmitRename={handleRenameSubmit}
            onCancelRename={() => setEditingId(null)}
            onRequestDelete={setConfirmDeleteId}
            onConfirmDelete={handleConfirmDelete}
          />
          <WeekTemplatePreviewPanel
            selectedTemplate={selectedTemplate}
            preview={preview}
            periodLabel={periodLabel}
            cannotApplyReason={cannotApplyReason}
            weekDates={weekDates}
            activeServices={activeServices}
            operationMode={db.settings.operationMode}
            rolesMap={rolesMap}
            employeeRows={employeeRows}
            skippedAbsenceLookup={skippedAbsenceLookup}
            understaffedByDate={understaffedByDate}
            getHalfDayConfig={getHalfDayConfig}
          />
        </div>

        <div className="px-5 py-3.5 border-t border-border bg-subtle/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-fg-muted">
            {selectedTemplate && preview ? (
              preview.replacedShiftCount > 0 ? (
                <span>
                  Remplacera les{" "}
                  <strong className="text-fg">
                    {preview.replacedShiftCount} créneau
                    {preview.replacedShiftCount > 1 ? "x" : ""}
                  </strong>{" "}
                  existants de cette semaine (snapshot automatique + annulable).
                </span>
              ) : (
                <span>
                  Appliquera ce modèle sur la semaine cible (action annulable).
                </span>
              )
            ) : (
              <span>
                Enregistrez vos semaines types (rotations, saisons, événements).
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border border-border text-xs font-medium text-fg-secondary hover:bg-hover transition-colors"
            >
              Fermer
            </button>
            <button
              type="button"
              onClick={() => void handleApplyClick()}
              disabled={
                !selectedTemplate || Boolean(cannotApplyReason) || isApplying
              }
              className="h-9 px-4 rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              {isApplying
                ? "Application…"
                : "Appliquer et remplacer la semaine"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
